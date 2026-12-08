# Godot Grid UI

Native Godot editor skin using the three palettes of The Grid Evolution UI.
[Real editor screenshots](screenshots.md) · [Verification results](validation.md)
The fork currently follows Godot **4.8 RC**, upstream commit
`3977c58c202fc13f62a41b0899656714d87844d7`.

## Using the interface

Fresh profiles start with **Grid** style and **Grid Mirage** palette.
Existing Godot profiles retain their saved choices. Select:

- Project Manager → Settings → Theme Style → **Grid**.
- Project Manager → Settings → Theme → **Grid Light / Grid Mirage / Grid Dark**.
- Inside a project: Editor → Editor Settings → Interface → Theme, with the same
  Style and Color Preset choices. Disable Follow System Theme to select a palette
  manually. System following in Grid style selects Grid Light or Grid Mirage.

The skin covers project management, editor panels, inspector, trees, controls,
tabs, popup surfaces, selection/focus states, and the script editor. Grid uses
8 px corner radii (scaled with the editor), subtle panel borders, accent tabs,
Golos Text for interface text, and Godot's bundled JetBrains Mono for code.
UI geometry stays suitable for the existing Godot editor workflows.

Custom main/code font paths keep priority. Custom syntax highlighting and
external `.tet` themes keep priority over Grid's default syntax colors.
Modern and Classic styles remain available. A Custom color preset uses the
normal native color derivation with the Grid font and geometry.

This delivery implements the editor's visual design. Grid accounts, classroom
data, exercise panels and server integration require separate product work.

## Source mapping

`editor/themes/grid/palette.json` records the source palette contract.
`editor/themes/theme_grid.cpp` maps it to Godot's theme configuration before
shared style resources are constructed. It then decorates panel borders and
active tabs on cloned StyleBoxes. No browser runtime or network service is
required by the skin.

Golos Text is embedded by the existing font-header generator; it is available
without an installed system font and uses the existing international fallbacks.
The existing JetBrains Mono is reused. See [provenance.json](provenance.json).

## Build and verification

Follow the normal Godot platform build requirements. Example Linux build:

```sh
python -m pip install scons
python -m SCons platform=linuxbsd target=editor dev_build=no debug_symbols=no -j6
python misc/grid-ui/smoke.py bin/godot.linuxbsd.editor.x86_64
```

For real screenshots with a working X11 display:

```sh
python misc/grid-ui/smoke.py bin/godot.linuxbsd.editor.x86_64 --screenshots artifacts/grid-ui
```

The smoke check starts a disposable project and settings profile. It exercises
all three themes and switching back to Light, native panel/code/tab colors,
Golos and JetBrains font selection, preserved custom highlighting, user font
priority, and original Modern/Classic styles. Screenshots cover 2D and Script.
The test never changes the operator's Godot profile or a real student project.

## C# / .NET

The fork retains Godot's C# module. The Windows artifact is a **.NET editor**
supporting both GDScript and C#. This Godot 4.8 branch targets **.NET 10**;
install the .NET 10 SDK when developing C# projects. Keep the `GodotSharp`
folder beside the editor executable when extracting the artifact.

The build workflow enables `module_mono_enabled=yes`, generates native C#
bindings, builds the managed assemblies and SDK packages, and verifies a
minimal C# scene by compiling it and running it through the built editor.
The Linux artifact in this workflow is the standard GDScript editor.
Platform export templates are separate Godot build products; this workflow
packages editors only.

The **Grid UI editor builds** GitHub workflow builds Linux and Windows editors
and publishes editor ZIP artifacts. It supports manual dispatch; final feature
branch pushes also trigger it. The Linux job runs the smoke check with screenshots.
