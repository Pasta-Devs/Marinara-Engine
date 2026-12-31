// What a foe of the story is armed with, read off the few words the story has for it.

type Arm = "fire" | "longGun" | "gun" | "bow" | "blade" | "axe" | "pole" | "blunt";

/** The words for a weapon, by what it is. The first kind that fits is meant: a torch is no club. */
const ARMS: ReadonlyArray<readonly [Arm, RegExp]> = [
  ["fire", /^(?:torch|flare|firebrand|molotov)(?:e?s)?$/u],
  ["longGun", /^(?:shotgun|rifle|carbine|musket|blunderbuss|smg)s?$/u],
  [
    "gun",
    /^(?:pistol|revolver|handgun|sidearm|derringer|gun|nailgun|machinegun|minigun|autocannon|cannon|turret|blaster|laser)s?$/u,
  ],
  ["bow", /^(?:bow|longbow|shortbow|crossbow|sling)s?$/u],
  [
    "blade",
    /^(?:kni(?:fe|ves)|(?:dagger|sword|shortsword|longsword|greatsword|machete|blade|razor|cleaver|sabre|saber|katana|scimitar|rapier|shiv|stiletto|bayonet|falchion|cutlass)(?:e?s)?)$/u,
  ],
  ["axe", /^(?:axes?|hatchets?|handaxes?|greataxes?|battleaxes?)$/u],
  [
    "pole",
    /^(?:spear|longspear|shortspear|trident|stake|halberd|pike|pitchfork|glaive|javelin|harpoon|polearm|lance)s?$/u,
  ],
  [
    "blunt",
    /^(?:bat|club|iron|crowbar|pipe|wrench|hammer|warhammer|mace|staff|stick|chain|cudgel|baton|nightstick|truncheon|flail|greatclub|maul|morningstar|quarterstaff|poker|cane|mallet|sledgehammer|bottle)s?$/u,
  ],
];
/** The weapon a few words end in or name, and those words up to it: "a rusty tire iron" is "Rusty tire iron". */
function armIn(words: string): { arm: Arm; name: string; word: string } | undefined {
  const parts = words
    .trim()
    .split(/\s+/u)
    .map((one) => one.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ""));
  for (let at = 0; at < parts.length; at++) {
    const word = parts[at]!.toLowerCase();
    const arm = ARMS.find(([, said]) => said.test(word))?.[0];
    // "Iron" alone is a metal, as in an iron ring.
    if (!arm || (word === "iron" && !/^(?:tire|tyre|branding|fire|soldering)$/iu.test(parts[at - 1] ?? ""))) continue;
    const said = parts
      .slice(Math.max(0, at - 2), at + 1)
      .filter((one) => !/^(?:an?|the|his|her|their|its|two|three|both|and|or|with|of|in|big|old)$/iu.test(one))
      .join(" ");
    return { arm, word, name: said.charAt(0).toUpperCase() + said.slice(1) };
  }
  return undefined;
}

/** The weapon a few words name, and whether it shoots: "his old service revolver". Undefined where they name none. */
export function rulesetArmNamed(words: string): { name: string; shoots: boolean } | undefined {
  const told = armIn(words);
  return told && { name: told.name, shoots: ["gun", "longGun", "bow"].includes(told.arm) };
}
