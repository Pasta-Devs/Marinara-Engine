The spelling dictionaries of Marinara Engine's desktop app

The .bdic files in the folder above this one are Hunspell dictionaries from the Chromium project, for Chromium's
spell-checker. They are unchanged: they come out of the hunspell_dictionaries.zip that Electron publishes with the
version of Electron in this app. They are files of their own, not part of the Engine, and each has its own licence.

README_<language>.txt says who made that language's dictionary and under which licence. These files are Chromium's own,
saved as UTF-8. LICENSE and the COPYING files came with the dictionaries, and cover the words that Chromium added.

  English (en-*)               the licences of SCOWL and of the lists in it, all in the README
  French (fr-FR)               MPL 2.0 (https://www.mozilla.org/MPL/2.0/)
  German (de-DE)               LGPL: it is made from the list in README_de_DE_neu.txt
  Hindi (hi-IN)                GPL
  Korean (ko)                  MPL 1.1, GPL 2.0 or LGPL 2.1
  Polish (pl-PL)               GPL, LGPL, MPL or Creative Commons ShareAlike 1.0
  Portuguese (pt-BR, pt-PT)    GPL 2
  Russian (ru-RU)              a BSD-style licence, in the README
  Spanish (es-ES)              GPL

README_de_DE.txt, for an older German list, holds the full text of the GNU General Public License, version 2.

The source of the .bdic files is the .dic files (word lists), .aff files (affix rules) and .dic_delta files (the words that
Chromium added, for the languages that have such a file). They are attached to each release of Marinara Engine, as
Marinara-Engine-<version>-spelling-dictionaries-source.zip (https://github.com/Pasta-Devs/Marinara-Engine/releases). They
come from Chromium's repository of dictionaries, at the revision that this version of Electron is built from:

Electron 45.8.2: https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries/+/cee14e319bb7603a1157bb4d1e216be64ee82b77
