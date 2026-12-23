extends CanvasLayer

var _gm: DinerGameManager
var _orders_box: HBoxContainer
var _susp_bar: ProgressBar
var _susp_fill: StyleBoxFlat
var _floor_rect: ColorRect
var _floor_label: Label
var _tut_panel: PanelContainer
var _tut_label: Label
var _ev_label: Label
var _timer_label: Label
var _cash_label: Label
var _p2_label: Label
var _overlay: Control
var _ov_title: Label
var _ov_stats: Label
var _ov_btn: Button
var _chef2: ChefController = null


func _ready() -> void:
	_build_ui()
	_gm = get_parent().get_node_or_null("DinerGameManager") as DinerGameManager
	if _gm:
		_gm.stats_changed.connect(_on_stats_changed)
		_gm.orders_updated.connect(_on_orders_updated)
		_gm.shift_finished.connect(_on_shift_finished)
		_gm.tutorial_updated.connect(_on_tutorial_updated)


func _process(_delta: float) -> void:
	if _gm and _gm.is_shift_active():
		var s := maxi(0, int(ceil(_gm.time_left)))
		_timer_label.text = "NIGHT %d  •  %02d:%02d" % [_gm.night, s / 60, s % 60]


func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey):
		return
	var ke := event as InputEventKey
	if not ke.pressed or ke.echo:
		return
	match ke.physical_keycode:
		KEY_2:
			toggle_p2()
		KEY_M:
			if _gm and _gm.sound:
				_gm.sound.toggle_bgm()
		KEY_ENTER, KEY_KP_ENTER:
			if _overlay.visible and _gm:
				_gm.start_night(_gm.night + 1 if _gm.state == DinerGameManager.GameState.WIN else _gm.night)
				_overlay.visible = false


func toggle_p2() -> void:
	if _chef2 != null and is_instance_valid(_chef2):
		_chef2.queue_free()
		_chef2 = null
		_p2_label.text = "P2: OFF (press 2)"
		return
	_chef2 = ChefController.new()
	_chef2.name = "Chef2"
	_chef2.player_index = 1
	_chef2.position = Vector3(0.4, 0.0, 2.8)
	get_parent().add_child(_chef2)
	_p2_label.text = "P2: ON (Arrows/Enter/RShift)"


func _on_stats_changed(cash: int, susp: float, ev_count: int, served: int) -> void:
	_cash_label.text = "Cash: $%d  |  Served: %d" % [cash, served]
	_susp_bar.value = susp
	if susp >= 65.0:
		_susp_fill.bg_color = Color("#FF3B30")
	elif susp >= 30.0:
		_susp_fill.bg_color = Color("#FFD23F")
	else:
		_susp_fill.bg_color = Color("#5CE66E")
	_ev_label.text = "⚠ %d EVIDENCE!" % ev_count if ev_count > 0 else "CLEAN ✓"
	_ev_label.add_theme_color_override("font_color", Color("#FF6A4E") if ev_count > 0 else Color("#8EF567"))
	if _gm and _floor_rect:
		var fl_ratio := clampf(_gm.suspicion_floor / 100.0, 0.0, 1.0)
		_floor_rect.anchor_right = fl_ratio
		_floor_rect.visible = _gm.suspicion_floor > 0.0
	if _gm and _floor_label:
		_floor_label.visible = _gm.suspicion_floor > 0.0
		_floor_label.text = "LOCKED FLOOR: %d%%" % int(_gm.suspicion_floor)


func _on_tutorial_updated(step: int, hint: String) -> void:
	if _tut_panel == null or _tut_label == null:
		return
	_tut_panel.visible = step > 0 and hint != ""
	_tut_label.text = hint


func _on_orders_updated(customers: Array) -> void:
	for ch in _orders_box.get_children():
		ch.queue_free()
	for c_var in customers:
		if not is_instance_valid(c_var): continue
		var c := c_var as AlienCustomer
		if c.is_served: continue
		var card := PanelContainer.new()
		card.custom_minimum_size = Vector2(138, 62)
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color(0.98, 0.94, 0.87, 0.94)
		sb.border_width_top = 6
		sb.border_color = Color("#348C94") if c.species == AlienCustomer.Species.BOAR else Color("#D94943")
		sb.corner_radius_top_left = 7
		sb.corner_radius_top_right = 7
		sb.corner_radius_bottom_left = 7
		sb.corner_radius_bottom_right = 7
		sb.content_margin_left = 8; sb.content_margin_right = 8
		sb.content_margin_top = 4; sb.content_margin_bottom = 4
		card.add_theme_stylebox_override("panel", sb)
		var vb := VBoxContainer.new()
		card.add_child(vb)
		var l1 := Label.new()
		l1.text = c.get_order_name()
		l1.add_theme_font_size_override("font_size", 12)
		l1.add_theme_color_override("font_color", Color("#2B1D14"))
		vb.add_child(l1)
		var l2 := Label.new()
		l2.text = "Table %d • %.0fs" % [c.table_index + 1, maxf(0.0, c.order_time_left)]
		l2.add_theme_font_size_override("font_size", 10)
		l2.add_theme_color_override("font_color", Color("#6E4B32"))
		vb.add_child(l2)
		_orders_box.add_child(card)


func _on_shift_finished(won: bool, stars: int, cash: int, served: int, busted: bool) -> void:
	_overlay.visible = true
	if busted:
		_ov_title.text = "🚨 BUSTED BY SPACE POLICE!"
		_ov_title.add_theme_color_override("font_color", Color("#FF4C3B"))
		_ov_btn.text = "Retry Night (Enter)"
	elif won:
		_ov_title.text = "NIGHT %d COMPLETE!  %s" % [_gm.night, "★".repeat(stars) + "☆".repeat(3 - stars)]
		_ov_title.add_theme_color_override("font_color", Color("#8EF567"))
		_ov_btn.text = "Next Night (Enter)"
	else:
		_ov_title.text = "NOT ENOUGH CASH!"
		_ov_title.add_theme_color_override("font_color", Color("#FFD23F"))
		_ov_btn.text = "Retry Night (Enter)"
	_ov_stats.text = "Cash: $%d   |   Served: %d   |   Bonks: %d   |   Evidence Burned: %d" % [
		cash, served, _gm.bonk_count, _gm.destroyed_evidence_count
	]


func _build_ui() -> void:
	var ps := StyleBoxFlat.new()
	ps.bg_color = Color(0.16, 0.12, 0.10, 0.86)
	ps.corner_radius_top_left = 10; ps.corner_radius_top_right = 10
	ps.corner_radius_bottom_left = 10; ps.corner_radius_bottom_right = 10
	ps.content_margin_left = 12; ps.content_margin_right = 12
	ps.content_margin_top = 8; ps.content_margin_bottom = 8

	# Top-left Orders
	_orders_box = HBoxContainer.new()
	_orders_box.position = Vector2(14, 12)
	_orders_box.add_theme_constant_override("separation", 8)
	add_child(_orders_box)

	# Top-center Space Police Suspicion Bar
	var sp := PanelContainer.new()
	sp.anchor_left = 0.5; sp.anchor_right = 0.5
	sp.offset_left = -150; sp.offset_right = 150
	sp.offset_top = 12; sp.offset_bottom = 78
	sp.add_theme_stylebox_override("panel", ps)
	add_child(sp)
	var sv := VBoxContainer.new()
	sp.add_child(sv)
	var sh := HBoxContainer.new()
	sv.add_child(sh)
	var sl := Label.new()
	sl.text = "SPACE POLICE SUSPICION"
	sl.add_theme_font_size_override("font_size", 11)
	sl.add_theme_color_override("font_color", Color("#FFF3D6"))
	sl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sh.add_child(sl)
	_ev_label = Label.new()
	_ev_label.text = "CLEAN ✓"
	_ev_label.add_theme_font_size_override("font_size", 11)
	sh.add_child(_ev_label)
	_susp_bar = ProgressBar.new()
	_susp_bar.show_percentage = true
	_susp_bar.max_value = 100.0
	_susp_bar.custom_minimum_size = Vector2(0, 18)
	_susp_fill = StyleBoxFlat.new()
	_susp_fill.bg_color = Color("#5CE66E")
	_susp_bar.add_theme_stylebox_override("fill", _susp_fill)
	_floor_rect = ColorRect.new()
	_floor_rect.color = Color("#7A1616")
	_floor_rect.anchor_left = 0.0
	_floor_rect.anchor_right = 0.0
	_floor_rect.anchor_top = 0.0
	_floor_rect.anchor_bottom = 1.0
	_floor_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_floor_rect.visible = false
	_susp_bar.add_child(_floor_rect)
	sv.add_child(_susp_bar)
	_floor_label = Label.new()
	_floor_label.add_theme_font_size_override("font_size", 10)
	_floor_label.add_theme_color_override("font_color", Color("#FF8A80"))
	_floor_label.visible = false
	sv.add_child(_floor_label)

	# Night 1 Tutorial Hint Banner (docked cleanly above bottom bar, never blocking room headers!)
	_tut_panel = PanelContainer.new()
	_tut_panel.anchor_left = 0.5; _tut_panel.anchor_right = 0.5
	_tut_panel.anchor_top = 1.0; _tut_panel.anchor_bottom = 1.0
	_tut_panel.offset_left = -330; _tut_panel.offset_right = 330
	_tut_panel.offset_top = -90; _tut_panel.offset_bottom = -52
	var tut_sb := ps.duplicate() as StyleBoxFlat
	tut_sb.border_width_left = 2; tut_sb.border_width_right = 2
	tut_sb.border_width_top = 2; tut_sb.border_width_bottom = 2
	tut_sb.border_color = Color("#FFD23F")
	_tut_panel.add_theme_stylebox_override("panel", tut_sb)
	_tut_panel.visible = false
	add_child(_tut_panel)
	_tut_label = Label.new()
	_tut_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_tut_label.add_theme_font_size_override("font_size", 13)
	_tut_label.add_theme_color_override("font_color", Color("#FFD23F"))
	_tut_panel.add_child(_tut_label)

	# Top-right Cash & Clock
	var rp := PanelContainer.new()
	rp.anchor_left = 1.0; rp.anchor_right = 1.0
	rp.offset_left = -270; rp.offset_right = -14
	rp.offset_top = 12; rp.offset_bottom = 86
	rp.add_theme_stylebox_override("panel", ps)
	add_child(rp)
	var rv := VBoxContainer.new()
	rp.add_child(rv)
	_timer_label = Label.new()
	_timer_label.text = "NIGHT 1  •  02:30"
	_timer_label.add_theme_font_size_override("font_size", 16)
	_timer_label.add_theme_color_override("font_color", Color("#FFD23F"))
	rv.add_child(_timer_label)
	_cash_label = Label.new()
	_cash_label.text = "Cash: $0  |  Served: 0"
	_cash_label.add_theme_font_size_override("font_size", 13)
	_cash_label.add_theme_color_override("font_color", Color("#FFF3D6"))
	rv.add_child(_cash_label)
	_p2_label = Label.new()
	_p2_label.text = "P2: OFF (press 2)"
	_p2_label.add_theme_font_size_override("font_size", 11)
	_p2_label.add_theme_color_override("font_color", Color("#F26D5B"))
	rv.add_child(_p2_label)

	# Bottom Controls Bar
	var bp := PanelContainer.new()
	bp.anchor_left = 0.0; bp.anchor_right = 1.0
	bp.anchor_top = 1.0; bp.anchor_bottom = 1.0
	bp.offset_left = 14; bp.offset_right = -14
	bp.offset_top = -46; bp.offset_bottom = -10
	bp.add_theme_stylebox_override("panel", ps)
	add_child(bp)
	var cl := Label.new()
	cl.text = "WASD Move  |  E Grab / Drag Body / Hide / Process / Chop / Grill / Burn / Serve  |  Space BONK / MOP  |  Q Toss  |  2 P2  |  M Music"
	cl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cl.add_theme_font_size_override("font_size", 13)
	cl.add_theme_color_override("font_color", Color("#FFF3D6"))
	bp.add_child(cl)

	# Win / Busted Overlay
	_overlay = Control.new()
	_overlay.anchor_left = 0.0; _overlay.anchor_right = 1.0
	_overlay.anchor_top = 0.0; _overlay.anchor_bottom = 1.0
	_overlay.visible = false
	add_child(_overlay)
	var dim := ColorRect.new()
	dim.anchor_left = 0.0; dim.anchor_right = 1.0
	dim.anchor_top = 0.0; dim.anchor_bottom = 1.0
	dim.color = Color(0.06, 0.04, 0.04, 0.62)
	_overlay.add_child(dim)
	var cc := CenterContainer.new()
	cc.anchor_left = 0.0; cc.anchor_right = 1.0
	cc.anchor_top = 0.0; cc.anchor_bottom = 1.0
	_overlay.add_child(cc)
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(520, 210)
	card.add_theme_stylebox_override("panel", ps)
	cc.add_child(card)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 14)
	card.add_child(cv)
	_ov_title = Label.new()
	_ov_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ov_title.add_theme_font_size_override("font_size", 28)
	cv.add_child(_ov_title)
	_ov_stats = Label.new()
	_ov_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_ov_stats.add_theme_font_size_override("font_size", 16)
	_ov_stats.add_theme_color_override("font_color", Color("#FFF3D6"))
	cv.add_child(_ov_stats)
	_ov_btn = Button.new()
	_ov_btn.custom_minimum_size = Vector2(220, 42)
	_ov_btn.pressed.connect(func() -> void:
		if _gm:
			_gm.start_night(_gm.night + 1 if _gm.state == DinerGameManager.GameState.WIN else _gm.night)
		_overlay.visible = false
	)
	cv.add_child(_ov_btn)
