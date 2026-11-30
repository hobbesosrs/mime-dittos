# Mime Dittos

Mr. Mime vs. Mr. Mime, Metronome only, in real Pokémon Stadium, right in the browser.

**Play:** https://hobbesosrs.github.io/mime-dittos/

1. The host opens the page, picks **their own** Pokémon Stadium (USA) ROM, and clicks Start. The ROM stays on their device and is never uploaded.
2. The page sets up the battle (about 40 seconds) and shows an invite link.
3. Player 2 opens the link and gets the live battle with a METRONOME button.
4. A **Moves history** panel lists the move Metronome called for each player, turn by turn, for every match (older matches fold away under the current one). It reads the game's memory but only shows a move once the game itself has shown it, so it never spoils a turn.
5. When a Mr. Mime faints, the winner and a **Play again** button appear on the battle screen. Metronome's PP is refilled after every use, so a long battle never gets stuck on "No PP".

No game files are included in this repository or sent to Player 2 (they only receive a video stream).

`battle.bin` is a ready-made battle snapshot, **encrypted with a key derived from the ROM itself**: it can only be
unlocked by a host who loads their own Pokémon Stadium (USA) v1.0 ROM, which skips the ~18 s menu setup. Without
that ROM it is unreadable, and the page falls back to setting the battle up from the menus.
Emulation by [EmulatorJS](https://emulatorjs.org); connections by [PeerJS](https://peerjs.com).
Pokémon Stadium © Nintendo / Creatures / GAME FREAK / HAL Laboratory. Fan project, not affiliated.
