# Mime Dittos

Mr. Mime vs. Mr. Mime, Metronome only, in real Pokémon Stadium, right in the browser.

**Play:** https://hobbesosrs.github.io/mime-dittos/

1. The host opens the page, picks **their own** Pokémon Stadium (USA) ROM, and clicks Start. The ROM stays on their device and is never uploaded.
2. The battle starts in a few seconds (or about 25 seconds if it has to be set up from the menus) and the page shows an invite link.
3. Player 2 opens the link and gets the live battle with a METRONOME button.
4. A **Moves history** panel lists the move Metronome called for each player, turn by turn, for every match (older matches fold away under the current one). It reads the game's memory but only shows a move once the game itself has shown it, so it never spoils a turn.
5. When a Mr. Mime faints, the winner and a **Play again** button appear on the battle screen. Metronome's PP is refilled after every use, so a long battle never gets stuck on "No PP".

6. **Become Mr. Mime:** each player can put their own face on their Mr. Mime. Pick a photo, line your eyes and mouth
   up with the guides, and your face appears on your Mime in battle (and in its portrait next to the HP bar). If a Mime
   uses **Transform**, it copies the other player's face until the next match. The editor has tips for taking a photo
   that works well at the game's tiny 64×64 size.
   Mr. Mime's head, arms and legs are recoloured to match your skin (or a colour you pick from the photo, any colour, or
   his own pink), and you can reopen the editor to adjust your face without choosing the photo again.
   **Expressions:** your face blinks, chants during Metronome's finger wag, and shouts when the move fires, like Mr. Mime's
   own face does. All 11 of the game's expressions are made from your one photo: a face finder locates your eyes, brows
   and lips (and lines the photo up for you), then the photo is gently warped (eyelids closed, eyes widened, brows lowered,
   mouth opened). It can be switched off in the editor. If no face is found (a drawing, say), the guides are used instead.
   **Privacy:** photos never leave your device. Photos you use are saved only in that browser (so you can adjust or
   reuse them) and can be deleted from the editor at any time. The face finder runs entirely in your browser. Only the
   64×64 face, its expressions and the skin colour are used: the host's
   go into their own game, and Player 2's are sent straight to the host's browser over the same peer-to-peer link as the
   button presses. Nothing is uploaded to this site.

No game files are included in this repository or sent to Player 2 (they only receive a video stream).

`battle.bin` is a ready-made battle snapshot, **encrypted with a key derived from the ROM itself**: it can only be
unlocked by a host who loads their own Pokémon Stadium (USA) v1.0 ROM, which skips the ~18 s menu setup. Without
that ROM it is unreadable, and the page falls back to setting the battle up from the menus.
Emulation by [EmulatorJS](https://emulatorjs.org); connections by [PeerJS](https://peerjs.com); face finding by
[MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (Google, Apache 2.0),
copied unmodified into `vendor/mediapipe/` (see `NOTICE.txt` there) so it loads from this site only.
Pokémon Stadium © Nintendo / Creatures / GAME FREAK / HAL Laboratory. Fan project, not affiliated.
