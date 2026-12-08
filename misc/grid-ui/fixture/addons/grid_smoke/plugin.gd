@tool
extends EditorPlugin

var failures: Array[String] = []

func _enter_tree() -> void:
	if not "--import" in OS.get_cmdline_args():
		_run.call_deferred()

func _check(condition: bool, message: String) -> void:
	if not condition:
		failures.append(message)
		push_error(message)

func _settle() -> void:
	# Match the settings dialog's editor notification after programmatic changes.
	get_tree().root.get_child(0).propagate_notification(EditorSettings.NOTIFICATION_EDITOR_SETTINGS_CHANGED)
	await get_tree().create_timer(0.7).timeout

func _run() -> void:
	await _settle()
	var settings := EditorInterface.get_editor_settings()
	_check(settings.get_setting("interface/theme/style") == "Grid", "Fresh profile uses Grid style")
	_check(settings.get_setting("interface/theme/color_preset") == "Grid Mirage", "Fresh profile uses Mirage")
	settings.set_setting("interface/theme/follow_system_theme", false)
	settings.set_setting("interface/theme/use_system_accent_color", false)
	settings.set_setting("interface/theme/icon_and_font_color", 0)
	settings.set_setting("text_editor/theme/color_theme", "Default")
	EditorInterface.open_scene_from_path("res://sample.tscn")
	var palette: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://palette.json"))
	var capture_dir := OS.get_environment("GRID_UI_SCREENSHOTS")
	for id in ["light", "mirage", "dark", "light"]:
		var tokens: Dictionary = palette[id]
		settings.set_setting("interface/theme/color_preset", tokens.label)
		await _settle()
		var theme := EditorInterface.get_editor_theme()
		_check(theme.get_color("accent_color", "Editor").is_equal_approx(Color(tokens.accent)), id + ": accent")
		_check(theme.get_color("background", "Editor").is_equal_approx(Color(tokens.bg)), id + ": background")
		_check(theme.get_color("font_color", "Button").is_equal_approx(Color(tokens.text)), id + ": button text")
		_check(theme.get_color("font_color", "CodeEdit").is_equal_approx(Color(tokens.text)), id + ": code text")
		_check(theme.get_stylebox("normal", "CodeEdit").bg_color.is_equal_approx(Color(tokens.editor)), id + ": code surface")
		_check(theme.get_stylebox("panel", "Tree").border_color.is_equal_approx(Color(tokens.border)), id + ": tree border")
		_check(theme.get_stylebox("tab_selected", "TabBar").border_color.is_equal_approx(Color(tokens.accent)), id + ": active tab")
		_check(theme.get_constant("dark_theme", "Editor") == int(tokens.dark), id + ": dark mode")
		_check("Golos" in theme.get_font("main", "EditorFonts").get_font_name(), id + ": Golos Text")
		_check("JetBrains" in theme.get_font("source", "EditorFonts").get_font_name(), id + ": JetBrains Mono")
		print("GRID_UI_PALETTE ", tokens.label)
		if not capture_dir.is_empty() and DisplayServer.get_name() != "headless":
			EditorInterface.set_main_screen_editor("2D")
			await _settle()
			await RenderingServer.frame_post_draw
			_check(get_viewport().get_texture().get_image().save_png(capture_dir.path_join("grid-" + id + "-2d.png")) == OK, "Save 2D screenshot")
			EditorInterface.edit_script(load("res://sample.gd"))
			EditorInterface.set_main_screen_editor("Script")
			await _settle()
			await RenderingServer.frame_post_draw
			_check(get_viewport().get_texture().get_image().save_png(capture_dir.path_join("grid-" + id + "-script.png")) == OK, "Save script screenshot")

	# Preserve explicitly customized highlighting across palette switches.
	settings.set_setting("text_editor/theme/color_theme", "Custom")
	settings.set_setting("text_editor/theme/highlighting/keyword_color", Color("#123456"))
	settings.set_setting("interface/theme/color_preset", "Grid Dark")
	await _settle()
	_check(settings.get_setting("text_editor/theme/highlighting/keyword_color").is_equal_approx(Color("#123456")), "Custom syntax colors survive palette switch")
	settings.set_setting("text_editor/theme/color_theme", "Default")

	# A user-selected font still overrides the bundled Grid typeface.
	settings.set_setting("interface/editor/fonts/main_font", OS.get_environment("GRID_UI_CUSTOM_FONT"))
	if not OS.get_environment("GRID_UI_CUSTOM_FONT").is_empty():
		await _settle()
		_check("Inter" in EditorInterface.get_editor_theme().get_font("main", "EditorFonts").get_font_name(), "Custom font takes priority")
	settings.set_setting("interface/editor/fonts/main_font", "")

	# Original styles and presets remain operational.
	for style in ["Modern", "Classic"]:
		settings.set_setting("interface/theme/style", style)
		settings.set_setting("interface/theme/color_preset", "Default")
		await _settle()
		_check("Inter" in EditorInterface.get_editor_theme().get_font("main", "EditorFonts").get_font_name(), style + ": original font")
		_check(settings.get_setting("interface/theme/corner_radius") == (4 if style == "Modern" else 3), style + ": original radius")

	if failures.is_empty():
		print("GRID_UI_SMOKE_OK")
		get_tree().quit(0)
	else:
		print("GRID_UI_SMOKE_FAILED ", failures)
		get_tree().quit(1)
