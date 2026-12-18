// `outline-none` (with any variant) hides the browser's focus ring, so a class list that has it must draw its own
// focus style: a ring, outline, border, shadow, background, underline or stroke under a focus variant, or a class from
// the `focusClasses` option, whose CSS draws one. The class list is every string in one className expression (cn
// arguments, both sides of a condition, same-file constants). An element that only code focuses (tabIndex={-1}) and a
// field inside a wrapper with a `focus-within:` style pass.

const OUTLINE_NONE = /(?:^|\s)(?:\S+:)?outline-none(?=\s|$)/u;
const FOCUS_STYLE =
  /(?:^|\s)\S*focus\S*:(?:ring(?:-(?!0(?:\s|$))\S+)?|outline(?:-(?!none|0(?:\s|$)|hidden)\S+)?|border-\S+|shadow-\S+|bg-\S+|underline|stroke-\S+)(?=\s|$)/u;
const FOCUS_WITHIN_STYLE =
  /(?:^|\s)\S*focus-within\S*:(?:ring(?:-(?!0(?:\s|$))\S+)?|outline(?:-(?!none|0(?:\s|$)|hidden)\S+)?|border-\S+|shadow-\S+|bg-\S+)(?=\s|$)/u;

/** The class list parts an expression can produce: its strings, and same-file constants it names. */
function classText(node, sourceCode, seen = new Set()) {
  if (!node || seen.has(node)) return "";
  seen.add(node);
  const parts = (nodes) => nodes.map((part) => classText(part, sourceCode, seen)).join(" ");
  switch (node.type) {
    case "Literal":
      return typeof node.value === "string" ? node.value : "";
    case "TemplateLiteral":
      return `${node.quasis.map((quasi) => quasi.value.cooked ?? "").join(" ")} ${parts(node.expressions)}`;
    case "CallExpression":
      return parts(node.arguments);
    case "ConditionalExpression":
      return parts([node.consequent, node.alternate]);
    case "LogicalExpression":
    case "BinaryExpression":
      return parts([node.left, node.right]);
    case "ArrayExpression":
      return parts(node.elements);
    case "ObjectExpression":
      return parts(node.properties.map((property) => (property.type === "Property" ? property.value : null)));
    case "MemberExpression":
      return classText(node.object, sourceCode, seen);
    case "TSAsExpression":
    case "TSSatisfiesExpression":
    case "TSNonNullExpression":
    case "JSXExpressionContainer":
      return classText(node.expression, sourceCode, seen);
    case "Identifier": {
      for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
        const variable = scope.set.get(node.name);
        if (variable) {
          return parts(variable.defs.filter((def) => def.type === "Variable").map((def) => def.node.init));
        }
      }
      return "";
    }
    default:
      return "";
  }
}

const CLASS_PARTS = new Set([
  "CallExpression",
  "ConditionalExpression",
  "LogicalExpression",
  "BinaryExpression",
  "ArrayExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
]);

/** The whole class expression a string belongs to: up through cn() arguments, conditions and joins. */
function classRoot(node) {
  let current = node;
  while (current.parent && CLASS_PARTS.has(current.parent.type)) {
    const parent = current.parent;
    if (parent.type === "CallExpression" && parent.callee === current) break;
    if (parent.type === "ConditionalExpression" && parent.test === current) break;
    current = parent;
  }
  return current;
}

function jsxElementOf(root) {
  let attribute = root.parent;
  if (attribute?.type === "JSXExpressionContainer") attribute = attribute.parent;
  return attribute?.type === "JSXAttribute" ? attribute.parent.parent : null;
}

function attributeOf(element, name) {
  return element.openingElement.attributes.find(
    (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === name,
  );
}

/** tabIndex={-1}, or a condition between -1 and no tabIndex: only code can focus the element. */
function onlyCodeFocuses(element) {
  const value = attributeOf(element, "tabIndex")?.value;
  const minusOne = (node) => node?.type === "UnaryExpression" && node.operator === "-" && node.argument.value === 1;
  const none = (node) => node?.type === "Identifier" && node.name === "undefined";
  const expression = value?.type === "JSXExpressionContainer" ? value.expression : value;
  if (expression?.type === "ConditionalExpression") {
    const branches = [expression.consequent, expression.alternate];
    return branches.some(minusOne) && branches.every((branch) => minusOne(branch) || none(branch));
  }
  return minusOne(expression);
}

/** A wrapper in the same JSX draws focus around the element: a `focus-within:` style or one of `focusClasses`. */
function insideFocusWithin(element, sourceCode, focusClasses) {
  for (let node = element.parent; node; node = node.parent) {
    if (node.type !== "JSXElement") continue;
    const className = attributeOf(node, "className")?.value;
    const text = className ? classText(className, sourceCode) : "";
    if (FOCUS_WITHIN_STYLE.test(text) || text.split(/\s+/u).some((name) => focusClasses.has(name))) return true;
  }
  return false;
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Require a visible focus style wherever `outline-none` hides the focus ring." },
    schema: [
      {
        type: "object",
        properties: { focusClasses: { type: "array", items: { type: "string" } } },
        additionalProperties: false,
      },
    ],
    messages: {
      missing:
        "`outline-none` hides the focus ring and this class list draws no focus style. Add one, such as `focus-visible:ring-2 focus-visible:ring-[var(--ring)]`, or tabIndex={-1} if only code focuses the element.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    const focusClasses = new Set(context.options[0]?.focusClasses ?? []);
    const checked = new Set();

    const drawsFocus = (text) => FOCUS_STYLE.test(text) || text.split(/\s+/u).some((name) => focusClasses.has(name));
    const covered = (root) => {
      if (drawsFocus(classText(root, sourceCode))) return true;
      const element = jsxElementOf(root);
      return Boolean(element && (onlyCodeFocuses(element) || insideFocusWithin(element, sourceCode, focusClasses)));
    };

    function check(node, text) {
      if (!OUTLINE_NONE.test(text)) return;
      const root = classRoot(node);
      if (checked.has(root)) return;
      checked.add(root);
      if (covered(root)) return;
      // A same-file constant passes when every className that uses it draws a focus style.
      const declarator = root.parent?.type === "VariableDeclarator" && root.parent.init === root ? root.parent : null;
      if (declarator && declarator.parent.parent?.type !== "ExportNamedDeclaration") {
        const uses = sourceCode
          .getDeclaredVariables(declarator)
          .flatMap((variable) => variable.references.filter((reference) => !reference.init));
        if (uses.length > 0 && uses.every((use) => covered(classRoot(use.identifier)))) return;
      }
      context.report({ node: root, messageId: "missing" });
    }

    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateLiteral(node) {
        check(node, node.quasis.map((quasi) => quasi.value.cooked ?? "").join(" "));
      },
    };
  },
};
