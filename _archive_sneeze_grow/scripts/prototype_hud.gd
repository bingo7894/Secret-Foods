extends CanvasLayer

var _grid_manager: GridManager
var _wave_manager: WaveManager
var _order_manager: OrderManager
var _network_manager: NetworkManager
var _player1: PlayerController

var _tickets_row: HBoxContainer
var _ticket_bars: Array = []

var _title_label: Label
var _score_label: Label
var _stars_label: Label
var _tool_label: Label
var _stage_badge: Label
var _toast_label: Label
var _p2_badge: Label
var _controls_label: Label

var _menu_overlay: Control
var _stage_cards: Array = []
var _net_status_label: Label
var _bgm_button: Button

var _result_overlay: Control
var _result_title: Label
var _result_stars: Label
var _result_stats: Label
var _result_button: Button

var _player2: PlayerController = null
var _toast_timer: float = 0.0
var _current_day: int = 1
var _current_quota: int = 100
var _current_state: int = WaveManager.DayState.SHIFT_ACTIVE
var _current_time: float = WaveManager.SHIFT_DURATION


func _ready() -> void:
	_build_ui()
	_grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	_wave_manager = get_parent().get_node_or_null("WaveManager") as WaveManager
	_order_manager = get_parent().get_node_or_null("OrderManager") as OrderManager
	_network_manager = get_parent().get_node_or_null("NetworkManager") as NetworkManager
	_player1 = get_parent().get_node_or_null("Player1") as PlayerController

	if _player1:
		_player1.tool_changed.connect(_on_tool_changed)
		_on_tool_changed(0, _player1.get_tool_name())

	if _network_manager:
		_network_manager.connection_status_changed.connect(_on_net_status_changed)

	if _grid_manager:
		_grid_manager.status_message.connect(_on_status_message)
		_grid_manager.score_changed.connect(_on_score_changed)

	if _order_manager:
		_order_manager.orders_changed.connect(_on_orders_changed)
		_order_manager.order_fulfilled.connect(_on_order_fulfilled)
		_on_orders_changed(_order_manager.active_orders)

	if _wave_manager:
		_wave_manager.state_changed.connect(_on_state_changed)
		_wave_manager.timer_updated.connect(_on_timer_updated)
		_wave_manager.day_result_ready.connect(_on_day_result_ready)
		_wave_manager.shift_summary_ready.connect(_on_shift_summary_ready)
		_on_state_changed(_wave_manager.current_state, _wave_manager.current_day, _wave_manager.get_current_quota(), _wave_manager.shift_time_left)


func _process(delta: float) -> void:
	if _toast_timer > 0.0:
		_toast_timer -= delta
		if _toast_timer <= 0.0 and _toast_label:
			_toast_label.text = "Press T for Demo Kitchen | F Poke Chili / Ring Bell | Space/G Throw Pot!"

	# Live-update ticket progress bars without rebuilding UI nodes
	if _order_manager:
		for i in range(mini(_ticket_bars.size(), _order_manager.active_orders.size())):
			var entry: Dictionary = _ticket_bars[i]
			var ord: Dictionary = _order_manager.active_orders[i]
			var bar: ProgressBar = entry["bar"]
			var ratio := clampf(float(ord["time_left"]) / maxf(1.0, float(ord["max_time"])), 0.0, 1.0)
			bar.value = ratio * 100.0
			var fill_sb: StyleBoxFlat = entry["fill_sb"]
			if ratio > 0.50:
				fill_sb.bg_color = Color("#5CE66E")
			elif ratio > 0.25:
				fill_sb.bg_color = Color("#FFD23F")
			else:
				fill_sb.bg_color = Color("#FF5A4E")


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey):
		return
	var ke := event as InputEventKey
	if not ke.pressed or ke.echo:
		return

	if _current_state == WaveManager.DayState.SHIFT_RESULT:
		if ke.physical_keycode in [KEY_ENTER, KEY_KP_ENTER, KEY_N, KEY_SPACE]:
			if _wave_manager:
				_wave_manager.request_next_or_retry()
		return

	match ke.physical_keycode:
		KEY_ESCAPE:
			toggle_menu()
		KEY_M:
			_toggle_bgm()
		KEY_2:
			_toggle_player2()
		KEY_T:
			if _grid_manager:
				_grid_manager.request_load_demo_combo()


func toggle_menu() -> void:
	if _menu_overlay == null:
		return
	_menu_overlay.visible = not _menu_overlay.visible
	if _menu_overlay.visible:
		_refresh_stage_cards()


func _refresh_stage_cards() -> void:
	if _wave_manager == null:
		return
	for i in range(_stage_cards.size()):
		var entry: Dictionary = _stage_cards[i]
		var s_num: int = int(entry["num"])
		var stars := int(_wave_manager.stage_stars.get(s_num, 0))
		var star_txt := ""
		for k in range(3):
			star_txt += "★" if k < stars else "☆"
		var star_lbl: Label = entry["star_lbl"]
		star_lbl.text = star_txt


func _toggle_bgm() -> void:
	if _grid_manager and _grid_manager.sound_synth:
		var muted := _grid_manager.sound_synth.toggle_bgm()
		if _bgm_button:
			_bgm_button.text = "BGM: OFF (M)" if muted else "BGM: ON (M)"
		_on_status_message("Music muted" if muted else "Music playing")


func _on_tool_changed(player_idx: int, tool_name: String) -> void:
	if player_idx == 0 and _tool_label:
		_tool_label.text = "Tool [Tab]: %s" % tool_name


func _on_net_status_changed(status_text: String, _is_conn: bool) -> void:
	if _net_status_label:
		_net_status_label.text = status_text
	_on_status_message(status_text)


func _toggle_player2() -> void:
	var root := get_parent()
	if _player2 != null and is_instance_valid(_player2):
		_player2.queue_free()
		_player2 = null
		_p2_badge.text = "P2: OFF (press 2)"
		if _wave_manager:
			_wave_manager.set_player_count(1)
		_on_status_message("Player 2 removed (1P Solo Stars)")
		return

	_player2 = PlayerController.new()
	_player2.name = "Player2"
	_player2.player_index = 1
	_player2.grid_manager = _grid_manager
	_player2.position = Vector3(1.6, 0.0, 3.25)
	root.add_child(_player2)
	_p2_badge.text = "P2: ON (Arrows/Enter/RShift)"
	if _wave_manager:
		_wave_manager.set_player_count(2)
	_on_status_message("Player 2 joined! Throw pots at each other with Space/G or RShift!")


func _on_orders_changed(orders: Array) -> void:
	if _tickets_row == null:
		return
	for ch in _tickets_row.get_children():
		ch.queue_free()
	_ticket_bars.clear()

	for ord_var in orders:
		var ord: Dictionary = ord_var
		var card := PanelContainer.new()
		card.custom_minimum_size = Vector2(158, 76)
		var card_sb := StyleBoxFlat.new()
		card_sb.bg_color = Color(0.98, 0.95, 0.88, 0.94)
		card_sb.border_width_top = 8
		card_sb.border_width_left = 2
		card_sb.border_width_right = 2
		card_sb.border_width_bottom = 2
		card_sb.border_color = ord["color"]
		card_sb.corner_radius_top_left = 8
		card_sb.corner_radius_top_right = 8
		card_sb.corner_radius_bottom_left = 8
		card_sb.corner_radius_bottom_right = 8
		card_sb.content_margin_left = 8
		card_sb.content_margin_right = 8
		card_sb.content_margin_top = 5
		card_sb.content_margin_bottom = 6
		card.add_theme_stylebox_override("panel", card_sb)
		_tickets_row.add_child(card)

		var vb := VBoxContainer.new()
		vb.add_theme_constant_override("separation", 2)
		card.add_child(vb)

		var hdr := HBoxContainer.new()
		vb.add_child(hdr)

		var name_lbl := Label.new()
		name_lbl.text = str(ord["name"])
		name_lbl.add_theme_font_size_override("font_size", 13)
		name_lbl.add_theme_color_override("font_color", Color("#2D1E12"))
		name_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hdr.add_child(name_lbl)

		var pay_lbl := Label.new()
		pay_lbl.text = "$%d" % int(ord["base_reward"])
		pay_lbl.add_theme_font_size_override("font_size", 12)
		pay_lbl.add_theme_color_override("font_color", Color("#2F7E29"))
		hdr.add_child(pay_lbl)

		var hint_lbl := Label.new()
		hint_lbl.text = str(ord["hint"])
		hint_lbl.add_theme_font_size_override("font_size", 10)
		hint_lbl.add_theme_color_override("font_color", Color("#6B4B32"))
		vb.add_child(hint_lbl)

		var bar := ProgressBar.new()
		bar.show_percentage = false
		bar.min_value = 0.0
		bar.max_value = 100.0
		bar.value = clampf(float(ord["time_left"]) / maxf(1.0, float(ord["max_time"])), 0.0, 1.0) * 100.0
		bar.custom_minimum_size = Vector2(0, 8)
		var bg_sb := StyleBoxFlat.new()
		bg_sb.bg_color = Color(0.22, 0.16, 0.12, 0.25)
		bg_sb.corner_radius_top_left = 4
		bg_sb.corner_radius_top_right = 4
		bg_sb.corner_radius_bottom_left = 4
		bg_sb.corner_radius_bottom_right = 4
		var fill_sb := StyleBoxFlat.new()
		fill_sb.bg_color = Color("#5CE66E")
		fill_sb.corner_radius_top_left = 4
		fill_sb.corner_radius_top_right = 4
		fill_sb.corner_radius_bottom_left = 4
		fill_sb.corner_radius_bottom_right = 4
		bar.add_theme_stylebox_override("background", bg_sb)
		bar.add_theme_stylebox_override("fill", fill_sb)
		vb.add_child(bar)

		_ticket_bars.append({"bar": bar, "fill_sb": fill_sb})


func _on_order_fulfilled(ord: Dictionary, payout: int, tip: int, streak: int) -> void:
	_on_status_message("SERVED %s! +$%d (Tip $%d | Streak ×%d)" % [str(ord["name"]), payout, tip, streak])


func _on_state_changed(state: int, day: int, quota: int, time_left: float) -> void:
	_current_state = state
	_current_day = day
	_current_quota = quota
	_current_time = time_left
	_refresh_header()
	_on_score_changed(
		_grid_manager.wave_score if _grid_manager else 0,
		_grid_manager.max_chain if _grid_manager else 0,
		_grid_manager.delivered_count if _grid_manager else 0
	)

	if state == WaveManager.DayState.SHIFT_ACTIVE:
		_result_overlay.visible = false
		_controls_label.text = "WASD Move | E Pick/Place | Space/G Throw | Space Use Tool | Tab Tool | Q/R Rotate | F Poke/Bell | T Demo | Esc Menu | M BGM"
	else:
		_controls_label.text = "Press Enter / Space (or click button) to continue!"
	_refresh_stage_badge(day)


func _refresh_stage_badge(day: int) -> void:
	if _stage_badge == null:
		return
	var st := StageCatalog.get_stage(day)
	_stage_badge.text = "%d. %s — %s" % [int(st["num"]), str(st["name"]), str(st["tagline"])]
	_stage_badge.add_theme_color_override("font_color", st["color"])


func _on_timer_updated(time_left: float) -> void:
	_current_time = time_left
	_refresh_header()


func _refresh_header() -> void:
	if _title_label == null:
		return
	var sec := maxi(0, int(ceil(_current_time)))
	var mm := sec / 60
	var ss := sec % 60
	if _current_state == WaveManager.DayState.SHIFT_ACTIVE:
		_title_label.text = "SHIFT %d  •  %02d:%02d" % [_current_day, mm, ss]
		_title_label.add_theme_color_override("font_color", Color("#FF6A4E") if sec <= 25 else Color("#FFD23F"))
	else:
		_title_label.text = "SHIFT %d  •  CLOSED" % _current_day
		_title_label.add_theme_color_override("font_color", Color("#8AD4FF"))


func _on_score_changed(score: int, _chain: int, _delivered: int) -> void:
	if _score_label == null:
		return
	var streak := _order_manager.tip_streak if _order_manager else 0
	_score_label.text = "Score: $%d  |  Streak: ×%d" % [score, streak]
	if score >= _current_quota:
		_score_label.add_theme_color_override("font_color", Color("#8EF567"))
	else:
		_score_label.add_theme_color_override("font_color", Color("#FFF3D6"))
	if _stars_label and _wave_manager:
		var th := _wave_manager.get_star_thresholds()
		_stars_label.text = "★$%d   ★★$%d   ★★★$%d" % [int(th[0]), int(th[1]), int(th[2])]


func _on_day_result_ready(day: int, score: int, quota: int, passed: bool, served: int, max_chain: int, paddle_saves: int) -> void:
	_result_overlay.visible = true
	if passed:
		_result_title.text = "SHIFT %d COMPLETE!" % day
		_result_title.add_theme_color_override("font_color", Color("#8EF567"))
		_result_button.text = "Next Stage %d  (Enter)" % (day + 1 if day < StageCatalog.get_stage_count() else 1)
	else:
		_result_title.text = "SHIFT %d FAILED!" % day
		_result_title.add_theme_color_override("font_color", Color("#FF7466"))
		_result_button.text = "Retry Shift %d  (Enter)" % day
	_result_stats.text = "Score: $%d / $%d\nServed: %d  •  Max Chain: %dx  •  Paddle Saves: %d" % [score, quota, served, max_chain, paddle_saves]


func _on_shift_summary_ready(stars: int, th: Array, crashes: int, expired: int) -> void:
	if _result_stars:
		var txt := ""
		for i in range(3):
			txt += "★ " if i < stars else "☆ "
		_result_stars.text = txt.strip_edges()
	if _result_stats:
		var score := _grid_manager.wave_score if _grid_manager else 0
		var served := _order_manager.orders_served if _order_manager else 0
		var saves := _grid_manager.paddle_saves_count if _grid_manager else 0
		_result_stats.text = "Score: $%d  (★$%d  ★★$%d  ★★★$%d)\nServed: %d  •  Expired: %d  •  Pot Crashes: %d  •  Saves: %d" % [
			score, int(th[0]), int(th[1]), int(th[2]), served, expired, crashes, saves
		]


func _on_status_message(text: String) -> void:
	if _toast_label:
		_toast_label.text = text
		_toast_timer = 4.0


func _build_ui() -> void:
	var panel_style := StyleBoxFlat.new()
	panel_style.bg_color = Color(0.16, 0.13, 0.10, 0.84)
	panel_style.corner_radius_top_left = 12
	panel_style.corner_radius_top_right = 12
	panel_style.corner_radius_bottom_left = 12
	panel_style.corner_radius_bottom_right = 12
	panel_style.content_margin_left = 14
	panel_style.content_margin_right = 14
	panel_style.content_margin_top = 8
	panel_style.content_margin_bottom = 8

	# Top-Left: Live Overcooked! Order Tickets tray
	_tickets_row = HBoxContainer.new()
	_tickets_row.position = Vector2(16, 12)
	_tickets_row.add_theme_constant_override("separation", 8)
	add_child(_tickets_row)

	# Top-Right: Shift clock, Score, Star thresholds, Tool & Menu button
	var status_panel := PanelContainer.new()
	status_panel.anchor_left = 1.0
	status_panel.anchor_right = 1.0
	status_panel.offset_left = -336
	status_panel.offset_right = -16
	status_panel.offset_top = 12
	status_panel.offset_bottom = 118
	status_panel.add_theme_stylebox_override("panel", panel_style)
	add_child(status_panel)

	var sv := VBoxContainer.new()
	sv.add_theme_constant_override("separation", 2)
	status_panel.add_child(sv)

	var top_r := HBoxContainer.new()
	sv.add_child(top_r)

	_title_label = Label.new()
	_title_label.text = "SHIFT 1  •  02:30"
	_title_label.add_theme_font_size_override("font_size", 17)
	_title_label.add_theme_color_override("font_color", Color("#FFD23F"))
	_title_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top_r.add_child(_title_label)

	var menu_btn := Button.new()
	menu_btn.text = "Stages (Esc)"
	menu_btn.add_theme_font_size_override("font_size", 11)
	menu_btn.pressed.connect(toggle_menu)
	top_r.add_child(menu_btn)

	_score_label = Label.new()
	_score_label.text = "Score: $0  |  Streak: ×0"
	_score_label.add_theme_font_size_override("font_size", 14)
	_score_label.add_theme_color_override("font_color", Color("#FFF3D6"))
	sv.add_child(_score_label)

	_stars_label = Label.new()
	_stars_label.text = "★$100   ★★$185   ★★★$280"
	_stars_label.add_theme_font_size_override("font_size", 11)
	_stars_label.add_theme_color_override("font_color", Color("#E8CFA6"))
	sv.add_child(_stars_label)

	var info_row := HBoxContainer.new()
	sv.add_child(info_row)

	_tool_label = Label.new()
	_tool_label.text = "Tool [Tab]: Leaf Paddle"
	_tool_label.add_theme_font_size_override("font_size", 11)
	_tool_label.add_theme_color_override("font_color", Color("#9EE87E"))
	_tool_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info_row.add_child(_tool_label)

	_p2_badge = Label.new()
	_p2_badge.text = "P2: OFF (2)"
	_p2_badge.add_theme_font_size_override("font_size", 11)
	_p2_badge.add_theme_color_override("font_color", Color("#F26D5B"))
	info_row.add_child(_p2_badge)

	_stage_badge = Label.new()
	_stage_badge.text = "Garden 5×5"
	_stage_badge.add_theme_font_size_override("font_size", 10)
	_stage_badge.add_theme_color_override("font_color", Color("#9EE87E"))
	sv.add_child(_stage_badge)

	# Pause / Stage Select / Online Co-op Menu Overlay (Esc)
	_build_menu_overlay()

	# Toast banner just above bottom bar
	_toast_label = Label.new()
	_toast_label.anchor_left = 0.0
	_toast_label.anchor_right = 1.0
	_toast_label.anchor_top = 1.0
	_toast_label.anchor_bottom = 1.0
	_toast_label.offset_top = -78
	_toast_label.offset_bottom = -52
	_toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast_label.text = "Press T for Demo Kitchen | F Poke Chili / Ring Bell | Space/G Throw Pot!"
	_toast_label.add_theme_font_size_override("font_size", 14)
	_toast_label.add_theme_color_override("font_color", Color("#FFF8EC"))
	_toast_label.add_theme_color_override("font_outline_color", Color(0.14, 0.09, 0.06, 0.92))
	_toast_label.add_theme_constant_override("outline_size", 6)
	add_child(_toast_label)

	# Bottom bar
	var bot_panel := PanelContainer.new()
	bot_panel.anchor_left = 0.0
	bot_panel.anchor_right = 1.0
	bot_panel.anchor_top = 1.0
	bot_panel.anchor_bottom = 1.0
	bot_panel.offset_left = 16
	bot_panel.offset_right = -16
	bot_panel.offset_top = -48
	bot_panel.offset_bottom = -12
	bot_panel.add_theme_stylebox_override("panel", panel_style)
	add_child(bot_panel)

	_controls_label = Label.new()
	_controls_label.text = "WASD Move  |  E Pick/Place  |  Space/G Throw Pot  |  Space Swing Paddle  |  Q/R Rotate  |  F Poke/Bell  |  T Demo  |  2 P2"
	_controls_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_controls_label.add_theme_font_size_override("font_size", 14)
	_controls_label.add_theme_color_override("font_color", Color("#FFF3D6"))
	bot_panel.add_child(_controls_label)

	# Centered Shift Result overlay card
	_result_overlay = Control.new()
	_result_overlay.anchor_left = 0.0
	_result_overlay.anchor_right = 1.0
	_result_overlay.anchor_top = 0.0
	_result_overlay.anchor_bottom = 1.0
	_result_overlay.visible = false
	add_child(_result_overlay)

	var dimmer := ColorRect.new()
	dimmer.anchor_left = 0.0
	dimmer.anchor_right = 1.0
	dimmer.anchor_top = 0.0
	dimmer.anchor_bottom = 1.0
	dimmer.color = Color(0.08, 0.06, 0.05, 0.48)
	_result_overlay.add_child(dimmer)

	var center := CenterContainer.new()
	center.anchor_left = 0.0
	center.anchor_right = 1.0
	center.anchor_top = 0.0
	center.anchor_bottom = 1.0
	_result_overlay.add_child(center)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(490, 270)
	var card_style := StyleBoxFlat.new()
	card_style.bg_color = Color(0.20, 0.16, 0.12, 0.95)
	card_style.border_width_left = 3
	card_style.border_width_top = 3
	card_style.border_width_right = 3
	card_style.border_width_bottom = 3
	card_style.border_color = Color("#FFD23F")
	card_style.corner_radius_top_left = 18
	card_style.corner_radius_top_right = 18
	card_style.corner_radius_bottom_left = 18
	card_style.corner_radius_bottom_right = 18
	card_style.content_margin_left = 28
	card_style.content_margin_right = 28
	card_style.content_margin_top = 22
	card_style.content_margin_bottom = 22
	card.add_theme_stylebox_override("panel", card_style)
	center.add_child(card)

	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 12)
	card.add_child(cv)

	_result_title = Label.new()
	_result_title.text = "SHIFT 1 COMPLETE!"
	_result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_result_title.add_theme_font_size_override("font_size", 30)
	cv.add_child(_result_title)

	_result_stars = Label.new()
	_result_stars.text = "★ ★ ☆"
	_result_stars.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_result_stars.add_theme_font_size_override("font_size", 36)
	_result_stars.add_theme_color_override("font_color", Color("#FFD23F"))
	cv.add_child(_result_stars)

	_result_stats = Label.new()
	_result_stats.text = ""
	_result_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_result_stats.add_theme_font_size_override("font_size", 16)
	_result_stats.add_theme_color_override("font_color", Color("#FFF8EC"))
	cv.add_child(_result_stats)

	_result_button = Button.new()
	_result_button.text = "Next Shift (Enter)"
	_result_button.custom_minimum_size = Vector2(220, 44)
	_result_button.add_theme_font_size_override("font_size", 17)
	_result_button.pressed.connect(func() -> void:
		if _wave_manager:
			_wave_manager.request_next_or_retry()
	)
	cv.add_child(_result_button)


func _build_menu_overlay() -> void:
	_menu_overlay = Control.new()
	_menu_overlay.anchor_left = 0.0
	_menu_overlay.anchor_right = 1.0
	_menu_overlay.anchor_top = 0.0
	_menu_overlay.anchor_bottom = 1.0
	_menu_overlay.visible = false
	add_child(_menu_overlay)

	var bg := ColorRect.new()
	bg.anchor_left = 0.0
	bg.anchor_right = 1.0
	bg.anchor_top = 0.0
	bg.anchor_bottom = 1.0
	bg.color = Color(0.08, 0.06, 0.05, 0.58)
	_menu_overlay.add_child(bg)

	var cc := CenterContainer.new()
	cc.anchor_left = 0.0
	cc.anchor_right = 1.0
	cc.anchor_top = 0.0
	cc.anchor_bottom = 1.0
	_menu_overlay.add_child(cc)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(640, 440)
	var cs := StyleBoxFlat.new()
	cs.bg_color = Color(0.18, 0.14, 0.10, 0.96)
	cs.border_width_left = 3
	cs.border_width_top = 3
	cs.border_width_right = 3
	cs.border_width_bottom = 3
	cs.border_color = Color("#FFD23F")
	cs.corner_radius_top_left = 16
	cs.corner_radius_top_right = 16
	cs.corner_radius_bottom_left = 16
	cs.corner_radius_bottom_right = 16
	cs.content_margin_left = 24
	cs.content_margin_right = 24
	cs.content_margin_top = 20
	cs.content_margin_bottom = 20
	card.add_theme_stylebox_override("panel", cs)
	cc.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	card.add_child(vb)

	var title := Label.new()
	title.text = "SNEEZE & GROW — KITCHEN MENU"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_size_override("font_size", 22)
	title.add_theme_color_override("font_color", Color("#FFD23F"))
	vb.add_child(title)

	# 6 Distinct Overcooked! Kitchen Stages (2x3 visual cards with stars!)
	var st_lbl := Label.new()
	st_lbl.text = "Choose a Kitchen Stage (6 Unique Layouts & Biomes):"
	st_lbl.add_theme_font_size_override("font_size", 13)
	st_lbl.add_theme_color_override("font_color", Color("#FFF3D6"))
	vb.add_child(st_lbl)

	var stage_grid := GridContainer.new()
	stage_grid.columns = 2
	stage_grid.add_theme_constant_override("h_separation", 10)
	stage_grid.add_theme_constant_override("v_separation", 8)
	vb.add_child(stage_grid)
	_stage_cards.clear()

	for d in range(1, StageCatalog.get_stage_count() + 1):
		var st := StageCatalog.get_stage(d)
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(288, 62)
		var btn_sb := StyleBoxFlat.new()
		btn_sb.bg_color = Color(0.24, 0.19, 0.15, 0.96)
		btn_sb.border_width_left = 8
		btn_sb.border_width_top = 2
		btn_sb.border_width_right = 2
		btn_sb.border_width_bottom = 2
		btn_sb.border_color = st["color"]
		btn_sb.corner_radius_top_left = 8
		btn_sb.corner_radius_top_right = 8
		btn_sb.corner_radius_bottom_left = 8
		btn_sb.corner_radius_bottom_right = 8
		btn.add_theme_stylebox_override("normal", btn_sb)

		var cv := VBoxContainer.new()
		cv.anchor_left = 0.0
		cv.anchor_right = 1.0
		cv.anchor_top = 0.0
		cv.anchor_bottom = 1.0
		cv.offset_left = 14
		cv.offset_right = -10
		cv.offset_top = 6
		cv.offset_bottom = -6
		cv.mouse_filter = Control.MOUSE_FILTER_IGNORE
		btn.add_child(cv)

		var hr := HBoxContainer.new()
		hr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		cv.add_child(hr)

		var s_title := Label.new()
		s_title.text = "%d. %s" % [int(st["num"]), str(st["name"])]
		s_title.add_theme_font_size_override("font_size", 13)
		s_title.add_theme_color_override("font_color", Color("#FFF8EC"))
		s_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		s_title.mouse_filter = Control.MOUSE_FILTER_IGNORE
		hr.add_child(s_title)

		var s_stars := Label.new()
		s_stars.text = "☆☆☆"
		s_stars.add_theme_font_size_override("font_size", 13)
		s_stars.add_theme_color_override("font_color", Color("#FFD23F"))
		s_stars.mouse_filter = Control.MOUSE_FILTER_IGNORE
		hr.add_child(s_stars)

		var s_tag := Label.new()
		s_tag.text = str(st["tagline"])
		s_tag.add_theme_font_size_override("font_size", 10)
		s_tag.add_theme_color_override("font_color", st["color"])
		s_tag.mouse_filter = Control.MOUSE_FILTER_IGNORE
		cv.add_child(s_tag)

		var captured_day := d
		btn.pressed.connect(func() -> void:
			if _wave_manager:
				_wave_manager.start_day(captured_day)
			_menu_overlay.visible = false
		)
		stage_grid.add_child(btn)
		_stage_cards.append({"num": d, "star_lbl": s_stars})

	# Role Tool Quick Select
	var t_lbl := Label.new()
	t_lbl.text = "P1 Role Tool:"
	t_lbl.add_theme_font_size_override("font_size", 12)
	t_lbl.add_theme_color_override("font_color", Color("#FFF3D6"))
	vb.add_child(t_lbl)

	var tool_row := HBoxContainer.new()
	tool_row.add_theme_constant_override("separation", 6)
	vb.add_child(tool_row)
	var tool_names: Array[String] = ["Leaf Paddle", "Leaf Blower", "Spark Can", "Tape Gun"]
	for ti in range(4):
		var tb := Button.new()
		tb.text = tool_names[ti]
		tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var cap_t := ti
		tb.pressed.connect(func() -> void:
			if _player1:
				_player1.set_tool(cap_t as PlayerController.ToolType)
		)
		tool_row.add_child(tb)

	# Online Co-op (ENet)
	var net_row := HBoxContainer.new()
	net_row.add_theme_constant_override("separation", 8)
	vb.add_child(net_row)

	var ip_edit := LineEdit.new()
	ip_edit.text = "127.0.0.1"
	ip_edit.placeholder_text = "Host IP"
	ip_edit.custom_minimum_size = Vector2(150, 34)
	net_row.add_child(ip_edit)

	var host_btn := Button.new()
	host_btn.text = "Host (7777)"
	host_btn.pressed.connect(func() -> void:
		if _network_manager:
			_network_manager.host_game()
	)
	net_row.add_child(host_btn)

	var join_btn := Button.new()
	join_btn.text = "Join"
	join_btn.pressed.connect(func() -> void:
		if _network_manager:
			_network_manager.join_game(ip_edit.text.strip_edges())
	)
	net_row.add_child(join_btn)

	var off_btn := Button.new()
	off_btn.text = "Offline"
	off_btn.pressed.connect(func() -> void:
		if _network_manager:
			_network_manager.leave_game()
	)
	net_row.add_child(off_btn)

	_net_status_label = Label.new()
	_net_status_label.text = "OFFLINE (Local 1–2P / Gamepad 1–4P)"
	_net_status_label.add_theme_font_size_override("font_size", 11)
	_net_status_label.add_theme_color_override("font_color", Color("#E8CFA6"))
	vb.add_child(_net_status_label)

	var bot_row := HBoxContainer.new()
	bot_row.add_theme_constant_override("separation", 10)
	vb.add_child(bot_row)

	_bgm_button = Button.new()
	_bgm_button.text = "BGM: ON (M)"
	_bgm_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_bgm_button.pressed.connect(_toggle_bgm)
	bot_row.add_child(_bgm_button)

	var close_btn := Button.new()
	close_btn.text = "Resume (Esc)"
	close_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	close_btn.pressed.connect(toggle_menu)
	bot_row.add_child(close_btn)
