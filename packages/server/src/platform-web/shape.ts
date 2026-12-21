// How a file in platform-web/ states the shape it keeps (#11270). The phone build swaps each one in for a Node module
// (scripts/web-core-switch.mjs), so each checks itself against that module with one of these types, and the server's
// type check fails, naming the export, when the two drift apart. A file states its check as `export type Shape = ...`;
// a type export is not one of the module's values, so it never counts as an export the other side lacks.

/**
 * A stand-in for a Node built-in or global: every export is one Node has, and Node's own fits the type the stand-in
 * declares, so a stand-in may offer less than Node but nothing different. The default export is left out, since Node's
 * modules declare none of their own.
 */
export type StandsInFor<Web, Node extends { [Name in Exclude<keyof Web, "default">]: Web[Name] }> = [Web, Node];

/** A web version of a platform module: exactly the platform module's exports, each usable where that one's is. */
export type WebVersionOf<Web extends Platform, Platform extends { [Name in keyof Web]: unknown }> = [Web, Platform];

/**
 * The public members of a platform class's instances. A class with private members accepts only its own instances, so
 * a web version builds one of these, checked member by member, and casts it to the class.
 */
export type PublicPart<Instance> = { [Name in keyof Instance]: Instance[Name] };
