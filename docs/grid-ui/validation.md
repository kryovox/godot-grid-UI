# Grid UI validation

Date: 2026-12-08. Native candidate: `93282a59321e228ed752ff3de994deac109f0ff6`.

| Check | Result |
| --- | --- |
| Full Linux editor compilation | Passed locally; optimized Linux CI build also passed |
| Fresh Grid/Mirage defaults | Passed |
| Light → Mirage → Dark → Light switching | Passed |
| Native button, panel, tab, code and background tokens | Passed |
| Correct light/dark theme detection | Passed |
| Golos Text and JetBrains Mono font selection | Passed |
| Explicit user font overrides bundled Golos | Passed |
| Custom syntax highlighting survives palette change | Passed |
| Original Modern/Classic fonts and corner radii | Passed |
| Same integration test with real X11/OpenGL rendering | Passed locally and in optimized Linux CI, `GRID_UI_SMOKE_OK` |
| Six actual editor screenshots | Saved; Light/Mirage/Dark × 2D/Script |
| C++ formatting / Python lint and formatting / whitespace | Passed |
| Windows .NET editor and C# execution | Passed: native build, managed assemblies, theme checks, C# compilation and execution |

Local compilation used `optimize=none vulkan=no wayland=no accesskit=no` for
the editor UI verification. The CI builds use the normal optimized native
editor configuration and retain Vulkan. The local renderer was Mesa llvmpipe.
The display environment has no audio device; Godot fell back to its dummy
audio driver. This did not affect the theme checks or screenshots.

The inherited full-platform upstream workflow initially ran its static gate.
It failed on Python formatting and upstream CODEOWNERS validation. Python
formatting was corrected and checked locally. Upstream CODEOWNERS remain
unchanged; the large upstream matrix is now manual-only in this fork.
The focused Grid workflow owns Linux/Windows .NET acceptance.

Both CI jobs completed successfully. The Windows artifact was downloaded, checked
against its Actions SHA-256 digest, and repackaged with the supported `_sc_`
portable profile, Russian launch instructions, build manifest and file checksums.
The final ZIP passed integrity and required-file checks.

Final archive: `Godot_Grid_UI_Windows_NET.zip` (105796117 bytes).
SHA-256: `f96ed6f0dac0f10f2ec37060f34128662834c8bbdf8d007121f37399c5a7d834`.

Export templates are outside this editor build. Existing course projects still
require compatibility testing against the fork's Godot 4.8 RC baseline.
