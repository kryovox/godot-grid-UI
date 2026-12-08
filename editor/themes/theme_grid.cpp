/**************************************************************************/
/*  theme_grid.cpp                                                        */
/**************************************************************************/
/*                         This file is part of:                          */
/*                             GODOT ENGINE                               */
/*                        https://godotengine.org                         */
/**************************************************************************/
/* Copyright (c) 2014-present Godot Engine contributors (see AUTHORS.md). */
/* Copyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.                  */
/*                                                                        */
/* Permission is hereby granted, free of charge, to any person obtaining  */
/* a copy of this software and associated documentation files (the        */
/* "Software"), to deal in the Software without restriction, including    */
/* without limitation the rights to use, copy, modify, merge, publish,    */
/* distribute, sublicense, and/or sell copies of the Software, and to     */
/* permit persons to whom the Software is furnished to do so, subject to  */
/* the following conditions:                                              */
/*                                                                        */
/* The above copyright notice and this permission notice shall be         */
/* included in all copies or substantial portions of the Software.        */
/*                                                                        */
/* THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,        */
/* EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF     */
/* MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. */
/* IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY   */
/* CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,   */
/* TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE      */
/* SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.                 */
/**************************************************************************/

#include "theme_grid.h"

#include "editor/editor_string_names.h"
#include "editor/themes/editor_scale.h"
#include "scene/resources/style_box_flat.h"

const ThemeGrid::Palette *ThemeGrid::get_palette(const String &p_preset) {
	static const Palette light = {
		Color::html("#F2F6FA"),
		Color::html("#FFFFFF"),
		Color::html("#007FA3"),
		Color::html("#C9D8E5"),
		Color::html("#172B40"),
		Color::html("#50677D"),
		Color::html("#FFFFFF"),
		Color::html("#18794E"),
		Color::html("#925300"),
		Color::html("#B42318"),
		false,
	};
	static const Palette mirage = {
		Color::html("#151F2B"),
		Color::html("#202D3B"),
		Color::html("#56D9F5"),
		Color::html("#354C60"),
		Color::html("#E4EEF7"),
		Color::html("#A4B8CB"),
		Color::html("#111B26"),
		Color::html("#6FE5AB"),
		Color::html("#FFD18A"),
		Color::html("#FF9C98"),
		true,
	};
	static const Palette dark = {
		Color::html("#080A0F"),
		Color::html("#141820"),
		Color::html("#FF4D45"),
		Color::html("#392B32"),
		Color::html("#F1F4F8"),
		Color::html("#A9B0BE"),
		Color::html("#0A0D13"),
		Color::html("#69DCA5"),
		Color::html("#FFC570"),
		Color::html("#FF938D"),
		true,
	};
	if (p_preset == "Grid Light") {
		return &light;
	}
	if (p_preset == "Grid Mirage") {
		return &mirage;
	}
	if (p_preset == "Grid Dark") {
		return &dark;
	}
	return nullptr;
}

void ThemeGrid::apply_shared_palette(const Ref<EditorTheme> &p_theme, EditorThemeManager::ThemeConfiguration &p_config) {
	const Palette *p = get_palette(p_config.preset);
	if (p == nullptr) {
		return;
	}

	// Resolve opaque surface colors for Godot's nested native controls.
	p_config.dark_color_1 = p->editor;
	p_config.dark_color_2 = p->bg;
	p_config.dark_color_3 = p->surface;
	p_config.contrast_color_1 = p->border;
	p_config.contrast_color_2 = p->muted;
	p_config.highlight_color = Color(p->accent, p->dark ? 0.18 : 0.12);
	p_config.highlight_disabled_color = Color(p->accent, 0.06);
	p_config.info_color = p->accent;
	p_config.success_color = p->success;
	p_config.warning_color = p->warning;
	p_config.error_color = p->error;
	p_config.extra_border_color_1 = p->border;
	p_config.extra_border_color_2 = p->border;

	p_config.font_color = p->text;
	p_config.font_secondary_color = p->muted;
	p_config.font_focus_color = p->text;
	p_config.font_hover_color = p->text;
	p_config.font_pressed_color = p->accent;
	p_config.font_hover_pressed_color = p->accent;
	p_config.font_disabled_color = Color(p->muted, 0.5);
	p_config.font_readonly_color = p->muted;
	p_config.font_placeholder_color = p->muted;

	p_config.surface_popup_color = p->surface;
	p_config.surface_lowest_color = p->bg;
	p_config.surface_lower_color = p->bg;
	p_config.surface_low_color = p->editor;
	p_config.surface_base_color = p->surface;
	p_config.surface_high_color = p->surface;
	p_config.surface_higher_color = p->surface.lerp(p->accent, 0.06);
	p_config.surface_highest_color = p->surface.lerp(p->accent, 0.10);
	p_config.button_normal_color = p->surface;
	p_config.button_hover_color = p->surface.lerp(p->accent, 0.10);
	p_config.button_pressed_color = p->surface.lerp(p->accent, 0.18);
	p_config.button_disabled_color = p->surface.lerp(p->bg, 0.5);
	p_config.button_border_normal_color = p->border;
	p_config.button_border_hover_color = p->accent;
	p_config.button_border_pressed_color = p->accent;
	p_config.flat_button_hover_color = p_config.button_hover_color;
	p_config.flat_button_pressed_color = p_config.button_pressed_color;
	p_config.flat_button_hover_pressed_color = p->surface.lerp(p->accent, 0.24);
	p_config.selection_color = Color(p->accent, p->dark ? 0.24 : 0.16);
	p_config.disabled_border_color = Color(p->border, 0.5);
	p_config.disabled_bg_color = p_config.button_disabled_color;
	p_config.separator_color = p->border;

	// ThemeModern already published its defaults; publish the Grid values before
	// it builds the shared styles and before standard/editor controls consume them.
	p_theme->set_color("dark_color_1", EditorStringName(Editor), p_config.dark_color_1);
	p_theme->set_color("dark_color_2", EditorStringName(Editor), p_config.dark_color_2);
	p_theme->set_color("dark_color_3", EditorStringName(Editor), p_config.dark_color_3);
	p_theme->set_color("contrast_color_1", EditorStringName(Editor), p_config.contrast_color_1);
	p_theme->set_color("contrast_color_2", EditorStringName(Editor), p_config.contrast_color_2);
	p_theme->set_color("highlight_color", EditorStringName(Editor), p_config.highlight_color);
	p_theme->set_color("highlight_disabled_color", EditorStringName(Editor), p_config.highlight_disabled_color);
	p_theme->set_color("success_color", EditorStringName(Editor), p_config.success_color);
	p_theme->set_color("warning_color", EditorStringName(Editor), p_config.warning_color);
	p_theme->set_color("error_color", EditorStringName(Editor), p_config.error_color);
	p_theme->set_color("extra_border_color_1", EditorStringName(Editor), p_config.extra_border_color_1);
	p_theme->set_color("extra_border_color_2", EditorStringName(Editor), p_config.extra_border_color_2);
	p_theme->set_color("font_color", EditorStringName(Editor), p_config.font_color);
	p_theme->set_color("font_focus_color", EditorStringName(Editor), p_config.font_focus_color);
	p_theme->set_color("font_hover_color", EditorStringName(Editor), p_config.font_hover_color);
	p_theme->set_color("font_pressed_color", EditorStringName(Editor), p_config.font_pressed_color);
	p_theme->set_color("font_hover_pressed_color", EditorStringName(Editor), p_config.font_hover_pressed_color);
	p_theme->set_color("font_disabled_color", EditorStringName(Editor), p_config.font_disabled_color);
	p_theme->set_color("font_readonly_color", EditorStringName(Editor), p_config.font_readonly_color);
	p_theme->set_color("font_placeholder_color", EditorStringName(Editor), p_config.font_placeholder_color);
	p_theme->set_color("selection_color", EditorStringName(Editor), p_config.selection_color);
	p_theme->set_color("disabled_border_color", EditorStringName(Editor), p_config.disabled_border_color);
	p_theme->set_color("disabled_bg_color", EditorStringName(Editor), p_config.disabled_bg_color);
	p_theme->set_color("separator_color", EditorStringName(Editor), p_config.separator_color);
}

void ThemeGrid::populate_editor_styles(const Ref<EditorTheme> &p_theme, const EditorThemeManager::ThemeConfiguration &p_config) {
	const Palette *p = get_palette(p_config.preset);
	if (p == nullptr) {
		return;
	}

	// Copy each resource so Grid decorations never alter an aliased style.
	const StringName panel_types[] = { "PanelContainer", "TabContainer", "TabContainerInner", "TabContainerOdd", "Tree", "ItemList", "PopupPanel" };
	for (const StringName &type : panel_types) {
		if (!p_theme->has_stylebox("panel", type)) {
			continue;
		}
		Ref<StyleBoxFlat> source = p_theme->get_stylebox("panel", type);
		if (source.is_null()) {
			if (type != StringName("Tree")) {
				continue;
			}
			// Modern's Tree panel is empty. Preserve its layout while giving Grid
			// trees the same bordered surface as the surrounding panel system.
			Ref<StyleBox> empty = p_theme->get_stylebox("panel", type);
			source.instantiate();
			source->set_corner_radius_all(EDSCALE_RND(p_config.corner_radius));
			for (int side = 0; side < 4; side++) {
				source->set_content_margin(Side(side), empty->get_content_margin(Side(side)));
			}
		}
		Ref<StyleBoxFlat> panel = source->duplicate();
		panel->set_bg_color(p->surface);
		panel->set_border_color(p->border);
		panel->set_border_width_all(MAX(1, EDSCALE_RND(1)));
		p_theme->set_stylebox("panel", type, panel);
	}

	const StringName tab_types[] = { "TabBar", "TabContainer", "TabBarInner", "TabContainerInner", "TabContainerOdd", "BottomPanel" };
	for (const StringName &type : tab_types) {
		if (!p_theme->has_stylebox("tab_selected", type)) {
			continue;
		}
		Ref<StyleBoxFlat> source = p_theme->get_stylebox("tab_selected", type);
		if (source.is_null()) {
			continue;
		}
		Ref<StyleBoxFlat> selected = source->duplicate();
		selected->set_bg_color(p->surface);
		selected->set_border_width(SIDE_BOTTOM, MAX(1, EDSCALE_RND(2)));
		selected->set_border_color(p->accent);
		p_theme->set_stylebox("tab_selected", type, selected);
		p_theme->set_color("font_selected_color", type, p->accent);
	}
}

void ThemeGrid::populate_text_editor_colors(HashMap<StringName, Color> &r_colors, const EditorThemeManager::ThemeConfiguration &p_config) {
	const Palette *p = get_palette(p_config.preset);
	if (p == nullptr) {
		return;
	}

	r_colors["text_editor/theme/highlighting/background_color"] = p->editor;
	r_colors["text_editor/theme/highlighting/text_color"] = p->text;
	r_colors["text_editor/theme/highlighting/keyword_color"] = p->accent;
	r_colors["text_editor/theme/highlighting/control_flow_keyword_color"] = p->accent;
	r_colors["text_editor/theme/highlighting/symbol_color"] = p->muted;
	r_colors["text_editor/theme/highlighting/comment_color"] = p->muted;
	r_colors["text_editor/theme/highlighting/doc_comment_color"] = p->muted;
	r_colors["text_editor/theme/highlighting/line_number_color"] = p->muted;
	r_colors["text_editor/theme/highlighting/safe_line_number_color"] = p->success;
	r_colors["text_editor/theme/highlighting/string_color"] = Color::html(p->dark ? "#A6E3A1" : "#286B39");
	r_colors["text_editor/theme/highlighting/number_color"] = Color::html(p->dark ? "#D8B9FF" : "#7541A2");
	r_colors["text_editor/theme/highlighting/function_color"] = p->accent;
	r_colors["text_editor/theme/highlighting/caret_color"] = p->text;
	r_colors["text_editor/theme/highlighting/selection_color"] = p_config.selection_color;
	r_colors["text_editor/theme/highlighting/current_line_color"] = Color(p->accent, 0.06);
	r_colors["text_editor/theme/highlighting/completion_background_color"] = p->surface;
	r_colors["text_editor/theme/highlighting/completion_font_color"] = p->text;
	r_colors["text_editor/theme/highlighting/completion_selected_color"] = p_config.selection_color;
	r_colors["text_editor/theme/highlighting/warning_underline_color"] = p->warning;
	r_colors["text_editor/theme/highlighting/error_underline_color"] = p->error;
}
