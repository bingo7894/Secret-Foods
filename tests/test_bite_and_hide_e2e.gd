extends SceneTree

var _stage: int = 0
var _main: Node
var _gm: DinerGameManager
var _world: DinerWorld
var _chef1: ChefController
var _hud: CanvasLayer
var _t: float = 0.0
var _boar: AlienCustomer
var _deer: AlienCustomer
var _ok: bool = true
var _ko_body: KnockedOutBody = null
var _buyer: AlienCustomer = null


func _initialize() -> void:
	var packed: PackedScene = load("res://scenes/main_diner.tscn")
	_main = packed.instantiate()
	root.add_child(_main)


func _process(delta: float) -> bool:
	_t += delta

	if _stage == 0:
		_gm = _main.get_node("DinerGameManager") as DinerGameManager
		_world = _main.get_node("DinerWorld") as DinerWorld
		_chef1 = _main.get_node("Chef1") as ChefController
		_hud = _main.get_node("DinerHUD") as CanvasLayer

		print("=== 1. VERIFY ALL 19 .GLB MODELS & ANIMATED PIVOTS ===")
		var models: Array[String] = [
			"res://assets/models/chef_player.glb",
			"res://assets/models/alien_boar.glb",
			"res://assets/models/alien_deer.glb",
			"res://assets/models/item_meat_boar.glb",
			"res://assets/models/item_meat_deer.glb",
			"res://assets/models/item_plate_dish.glb",
			"res://assets/models/prop_diner_booth.glb",
			"res://assets/models/prop_starter_crate.glb",
			"res://assets/models/prop_meat_processor.glb",
			"res://assets/models/prop_chop_station.glb",
			"res://assets/models/prop_grill_station.glb",
			"res://assets/models/prop_incinerator.glb",
			"res://assets/models/prop_dumpster.glb",
			"res://assets/models/prop_restroom_stall.glb",
			"res://assets/models/prop_restroom_sink.glb",
			"res://assets/models/prop_soda_machine.glb",
			"res://assets/models/item_lure_soda.glb",
			"res://assets/models/prop_wet_sign.glb",
			"res://assets/models/prop_radio.glb",
		]
		for p: String in models:
			if not ResourceLoader.exists(p):
				print("FAIL missing model: ", p)
				_ok = false
		var has_pivots := true
		for spot_var in _world.hide_spots:
			var spot: Dictionary = spot_var
			var lid: Node3D = spot["lid_node"]
			if lid == null:
				print("FAIL missing lid_node for spot: ", spot["id"])
				has_pivots = false
			else:
				print("OK hide pivot %s -> %s" % [spot["id"], lid.name])
		if not has_pivots:
			_ok = false
		print("OK: checked all %d .glb models" % models.size())

		print("=== 2. VERIFY NIGHT 1 TUTORIAL & SUSPICION CAP (<100) ===")
		if _gm.tutorial_step != 1:
			print("FAIL: expected Night 1 tutorial_step=1, got ", _gm.tutorial_step)
			_ok = false
		var capped := _gm._clamp_suspicion(150.0)
		print("Night 1 tutorial_step=%d, capped_susp=%.1f (want 99.0)" % [_gm.tutorial_step, capped])
		if capped >= 100.0:
			print("FAIL: Night 1 tutorial must keep suspicion < 100")
			_ok = false

		# Disable tutorial for deterministic sandbox assertions
		_gm.tutorial_enabled = false
		_gm.tutorial_step = 0
		_gm.emit_signal("tutorial_updated", 0, "")
		_gm.suspicion = 0.0
		_gm.suspicion_floor = 0.0

		for c in _gm.customers.duplicate():
			if is_instance_valid(c): c.queue_free()
		_gm.customers.clear()

		# Spawn seated Deer in Dining Room facing straight left/west toward (-4.8, 0, 1.55)
		_deer = _gm.spawn_customer(AlienCustomer.Species.DEER, 1, ItemEntity.ItemKind.DISH_DEER_BURGER, false)
		_deer._waypoints.clear()
		_deer.state = AlienCustomer.State.SEATED
		_deer.global_position = Vector3(-1.12, 0.0, 1.55)
		_deer._forward_vec = Vector3(-1.0, 0.0, 0.0)

		# Spawn secluded Boar in Restroom (-4.85, 0, -2.75)
		_boar = _gm.spawn_customer(AlienCustomer.Species.BOAR, 0, ItemEntity.ItemKind.DISH_BOAR_STEAK, false)
		_boar._waypoints.clear()
		_boar.state = AlienCustomer.State.IN_RESTROOM
		_boar.global_position = DinerWorld.RESTROOM_SPOT

		_stage = 1
		_t = 0.0
		return false

	if _stage == 1 and _t >= 0.15:
		print("=== 3. WALL-OCCLUDED STEALTH VISION CONES ===")
		var w_rest := _gm.get_witnesses_at(_boar.global_position, _boar)
		var w_alley := _gm.get_witnesses_at(DinerWorld.SMOKING_SPOT, _boar)
		var w_dining := _gm.get_witnesses_at(Vector3(-3.0, 0.0, 1.55), _boar)
		print("Witnesses: Restroom=%d (want 0), SmokingAlley=%d (want 0), DiningFront=%d (want >=1)" % [
			w_rest.size(), w_alley.size(), w_dining.size()
		])
		if w_rest.size() != 0 or w_alley.size() != 0 or w_dining.size() < 1:
			_ok = false

		print("=== 4. 8.1 SPACE PRIORITY & SEATED-BONK SAFETY ===")
		var test_goo := GooPuddle.new()
		test_goo.setup(Color("#B54CFF"), _deer.global_position + Vector3(0.3, 0.0, 0.0))
		_main.add_child(test_goo)
		_gm.goo_puddles.append(test_goo)
		_chef1.global_position = _deer.global_position + Vector3(0.3, 0.0, 0.3)
		_chef1._action_cd = 0.0
		_chef1.try_bonk_or_mop()
		print("Near SEATED Deer + Goo: deer_bonked=%s (want false), goo_scrub=%.2f (want >0)" % [
			_deer.has_been_bonked, test_goo.scrub_progress
		])
		if _deer.has_been_bonked or test_goo.scrub_progress <= 0.0:
			print("FAIL: Space near seated diner should scrub goo without bonking seated diner")
			_ok = false
		test_goo.queue_free()
		_gm.goo_puddles.clear()

		# Now verify BONK takes priority over MOP when a non-seated customer is in range
		var prio_goo := GooPuddle.new()
		prio_goo.setup(Color("#B54CFF"), DinerWorld.RESTROOM_SPOT)
		_main.add_child(prio_goo)
		_gm.goo_puddles.append(prio_goo)
		_chef1.global_position = DinerWorld.RESTROOM_SPOT + Vector3(0.35, 0.0, 0.35)
		_chef1._action_cd = 0.0
		_chef1.try_bonk_or_mop()
		var ev_after := _gm.get_active_evidence_count()
		var raw_meat_count := 0
		for it_var in _gm.loose_items:
			if is_instance_valid(it_var) and (it_var as ItemEntity).is_raw_meat():
				raw_meat_count += 1
		print("BONK priority over MOP: boar_bonked=%s (want true), prio_goo_scrub=%.2f (want 0.0), susp=%.1f, ev=%d, knocked=%d, raw_meat=%d" % [
			_boar.has_been_bonked, prio_goo.scrub_progress, _gm.suspicion, ev_after, _gm.knocked_bodies.size(), raw_meat_count
		])
		if not _boar.has_been_bonked or prio_goo.scrub_progress > 0.0 or _gm.suspicion > 0.1 or _gm.knocked_bodies.size() != 1 or raw_meat_count != 0:
			print("FAIL: BONK priority or stealth KO body spawn failed")
			_ok = false
			quit(1)
			return true
		prio_goo.queue_free()
		_gm.goo_puddles.erase(prio_goo)
		_ko_body = _gm.knocked_bodies[0] as KnockedOutBody

		print("=== 5. DRAG SLOWDOWN & HIDE IN RESTROOM STALL ===")
		_chef1.global_position = _ko_body.global_position + Vector3(0.3, 0.0, 0.3)
		var grabbed := _chef1.try_interact()
		var eff_speed := _chef1.get_effective_move_speed()
		print("Grabbed KO body: %s, speed=%.2f (base=%.2f)" % [grabbed, eff_speed, _chef1.move_speed])
		if not grabbed or _chef1.dragged_body != _ko_body or eff_speed >= _chef1.move_speed * 0.7:
			_ok = false

		_chef1.global_position = Vector3(-5.05, 0.0, -2.90)
		var ev_before_hide := _gm.get_active_evidence_count()
		var hid := _chef1.try_interact()
		var ev_after_hide := _gm.get_active_evidence_count()
		print("Hid body: %s, is_hidden=%s, evidence %d -> %d" % [hid, _ko_body.is_hidden, ev_before_hide, ev_after_hide])
		if not hid or not _ko_body.is_hidden or ev_after_hide != ev_before_hide - 1:
			_ok = false

		# Clean remaining puddle & cap
		var gp: GooPuddle = _gm.goo_puddles[0]
		gp.scrub(0.6)
		gp.scrub(0.6)
		for it_var in _gm.loose_items.duplicate():
			var it := it_var as ItemEntity
			if it.is_evidence():
				_gm.loose_items.erase(it)
				_gm.destroy_evidence_item(it, Vector3(1.9, 0.0, -3.65))
		_stage = 2
		_t = 0.0
		return false

	if _stage == 2 and _t >= 0.15:
		var inspector := _gm.spawn_customer(AlienCustomer.Species.DEER, 2, ItemEntity.ItemKind.DISH_DEER_BURGER, false)
		inspector._waypoints.clear()
		inspector.state = AlienCustomer.State.IN_RESTROOM
		inspector.global_position = Vector3(-4.2, 0.0, -2.75)
		inspector._forward_vec = (Vector3(-5.85, 0.0, -3.45) - inspector.global_position).normalized()
		inspector._scan_for_evidence()
		print("After cleanup + hidden body: ev=%d (want 0), inspector_state=%d (want IN_RESTROOM=%d)" % [
			_gm.get_active_evidence_count(), inspector.state, AlienCustomer.State.IN_RESTROOM
		])
		if _gm.get_active_evidence_count() != 0 or inspector.state == AlienCustomer.State.PANIC_WITNESS:
			_ok = false
		inspector.queue_free()
		_gm.customers.erase(inspector)

		print("=== 6. RETRIEVE BODY & WITNESS SEES DRAGGED BODY ===")
		_chef1.global_position = Vector3(-5.05, 0.0, -2.90)
		var retrieved := _chef1.try_interact()
		if not retrieved or _ko_body.is_hidden or _chef1.dragged_body != _ko_body:
			_ok = false
		_chef1.global_position = Vector3(-2.6, 0.0, 1.55)
		_chef1._visual_root.rotation.y = atan2(-1.0, 0.0)
		_stage = 3
		_t = 0.0
		return false

	if _stage == 3 and _t >= 0.15:
		_deer._scan_for_evidence()
		print("Deer state after seeing dragged body: %d (PANIC_WITNESS=%d), susp=%.1f" % [
			_deer.state, AlienCustomer.State.PANIC_WITNESS, _gm.suspicion
		])
		if _deer.state != AlienCustomer.State.PANIC_WITNESS:
			_ok = false

		print("=== 7. PROCESSOR -> CHOP -> GRILL -> SERVE (EXACT + WRONG DISH) ===")
		_deer.queue_free()
		_gm.customers.clear()
		_buyer = _gm.spawn_customer(AlienCustomer.Species.DEER, 0, ItemEntity.ItemKind.DISH_BOAR_STEAK, false)
		_buyer._waypoints.clear()
		_buyer.state = AlienCustomer.State.SEATED
		_buyer.global_position = Vector3(-3.82, 0.0, 1.55)

		_chef1.global_position = Vector3(0.15, 0.0, -0.95)
		var fed := _chef1.try_interact()
		print("Fed processor: %s, dragged_body=%s" % [fed, _chef1.dragged_body])
		if not fed or _chef1.dragged_body != null:
			_ok = false
		_stage = 4
		_t = 0.0
		return false

	if _stage == 4 and _t >= 2.5:
		_chef1.global_position = Vector3(0.15, 0.0, -0.95)
		_chef1.try_interact()
		var got_raw := (_chef1.held_item != null and _chef1.held_item.kind == ItemEntity.ItemKind.RAW_BOAR)
		print("Processor output RAW_BOAR picked up: ", got_raw)
		if not got_raw:
			_ok = false
		else:
			_chef1.global_position = Vector3(-1.55, 0.0, -3.0)
			_chef1.try_interact()
			_chef1.try_interact()
			_chef1.try_interact()
			_chef1.global_position = Vector3(-0.25, 0.0, -3.0)
			_chef1.try_interact()
		_stage = 5
		_t = 0.0
		return false

	if _stage == 5 and _t >= 3.8:
		_chef1.global_position = Vector3(-0.25, 0.0, -3.0)
		_chef1.try_interact()
		var dish_ok := (_chef1.held_item != null and _chef1.held_item.kind == ItemEntity.ItemKind.DISH_BOAR_STEAK)
		if not dish_ok:
			_ok = false
		_chef1.global_position = Vector3(-3.4, 0.0, 1.55)
		_chef1.try_interact()
		print("After exact serving: cash=$%d served=%d" % [_gm.cash, _gm.served_count])
		if _gm.cash < 60 or _gm.served_count < 1:
			_ok = false

		# Test 8.1 Wrong Dish (50% base = $30, $0 tip, +8 susp)
		var cash_before_wrong := _gm.cash
		var susp_before_wrong := _gm.suspicion
		var pickier := _gm.spawn_customer(AlienCustomer.Species.DEER, 1, ItemEntity.ItemKind.DISH_DEER_BURGER, false)
		pickier._waypoints.clear()
		pickier.state = AlienCustomer.State.SEATED
		pickier.global_position = Vector3(-1.12, 0.0, 1.55)
		var wrong_plate := ItemEntity.new()
		wrong_plate.setup(ItemEntity.ItemKind.DISH_BOAR_STEAK)
		_main.add_child(wrong_plate)
		var wrong_ok := _gm.serve_dish_to_customer(wrong_plate, pickier)
		var cash_delta := _gm.cash - cash_before_wrong
		var susp_delta := _gm.suspicion - susp_before_wrong
		print("Wrong dish: ok=%s, cash_delta=$%d (want $30), susp_delta=%.1f (want 8.0)" % [wrong_ok, cash_delta, susp_delta])
		if not wrong_ok or cash_delta != 30 or absf(susp_delta - 8.0) > 0.5:
			print("FAIL: wrong dish payout/suspicion mismatch")
			_ok = false
		pickier.queue_free()
		_gm.customers.erase(pickier)

		print("=== 8. 8.1 PERMANENT SUSPICION FLOOR ===")
		_gm.suspicion = 0.0
		_gm.suspicion_floor = 0.0
		_gm._on_witness_escaped(null)
		var floor_after_1 := _gm.suspicion_floor
		# Burn fake evidence (-10) and verify suspicion cannot drop below floor_after_1
		var fake_ev := ItemEntity.new()
		fake_ev.setup(ItemEntity.ItemKind.EVIDENCE_BOAR_CAP)
		_main.add_child(fake_ev)
		_gm.suspicion = floor_after_1 + 2.0
		_gm.destroy_evidence_item(fake_ev, Vector3(1.9, 0.0, -3.65))
		var clamped_ok := absf(_gm.suspicion - floor_after_1) < 0.05
		# Escape 4 more times -> capped at 60.0
		for _i in range(4):
			_gm._on_witness_escaped(null)
		print("Floor after 1=%0.1f (want 15.0), clamped_ok=%s, capped_floor=%0.1f (want 60.0)" % [
			floor_after_1, clamped_ok, _gm.suspicion_floor
		])
		if absf(floor_after_1 - 15.0) > 0.05 or not clamped_ok or absf(_gm.suspicion_floor - 60.0) > 0.05:
			print("FAIL: permanent suspicion floor logic wrong")
			_ok = false

		print("=== 9. 8.3 PHASE A: SODA, WET SIGN & RADIO ===")
		var soda_cup := _world.dispense_lure_soda()
		_main.add_child(soda_cup)
		var lure_target := _gm.spawn_customer(AlienCustomer.Species.DEER, 1, ItemEntity.ItemKind.DISH_DEER_BURGER, true)
		lure_target._waypoints.clear()
		lure_target.state = AlienCustomer.State.SEATED
		lure_target.global_position = Vector3(-1.12, 0.0, 1.55)
		var soda_ok := _gm.serve_lure_soda_to_customer(soda_cup, lure_target)
		print("Lure Soda: served=%s, uses_left=%d (want 2), target_state=%d (GOING_RESTROOM=%d)" % [
			soda_ok, _world.soda_uses_left, lure_target.state, AlienCustomer.State.GOING_RESTROOM
		])
		if not soda_ok or _world.soda_uses_left != 2 or lure_target.state != AlienCustomer.State.GOING_RESTROOM:
			print("FAIL: Lure Soda broken")
			_ok = false

		# Deploy Wet Floor Sign & verify customer near door turns away
		var deployed := _world.deploy_wet_sign()
		lure_target.global_position = DinerWorld.RESTROOM_DOOR + Vector3(0.0, 0.0, 0.7)
		lure_target._physics_process(0.016)
		print("Wet Floor Sign: deployed=%s, blocked=%s, turned_away_state=%d (want ENTERING=%d)" % [
			deployed, _world.is_restroom_blocked(), lure_target.state, AlienCustomer.State.ENTERING
		])
		if not deployed or not _world.is_restroom_blocked() or lure_target.state != AlienCustomer.State.ENTERING:
			print("FAIL: Wet Floor Sign block failed")
			_ok = false
		lure_target.queue_free()
		_gm.customers.erase(lure_target)

		# Toggle Squeaky Diner Radio & verify seated Boar leaves for Smoking Alley
		var radio_boar := _gm.spawn_customer(AlienCustomer.Species.BOAR, 2, ItemEntity.ItemKind.DISH_BOAR_STEAK, false)
		radio_boar._waypoints.clear()
		radio_boar.state = AlienCustomer.State.SEATED
		radio_boar.global_position = Vector3(1.52, 0.0, 1.55)
		var r_on := _world.toggle_radio()
		var lured_cnt := _gm.trigger_radio_lure()
		print("Radio: on=%s, lured_boars=%d (want >=1), boar_state=%d (GOING_SMOKING=%d)" % [
			r_on, lured_cnt, radio_boar.state, AlienCustomer.State.GOING_SMOKING
		])
		if not r_on or lured_cnt < 1 or radio_boar.state != AlienCustomer.State.GOING_SMOKING:
			print("FAIL: Squeaky Radio lure failed")
			_ok = false

		print("=== 10. 2P CO-OP TOGGLE ===")
		_hud.call("toggle_p2")
		var has_p2 := _main.get_node_or_null("Chef2") != null
		print("Chef2 spawned: ", has_p2)
		if not has_p2:
			_ok = false

		print("=== 11. PHYSICS COLLIDERS & NO-SILENT-DROP GUARD ===")
		# Drive Chef1 straight north into Grill 2 (0.85, 0, -3.65)
		_chef1.global_position = Vector3(0.85, 0.0, -2.55)
		for _f in range(25):
			_chef1.velocity = Vector3(0.0, 0.0, -5.2)
			_chef1.move_and_slide()
		var d_grill := Vector2(_chef1.global_position.x, _chef1.global_position.z).distance_to(Vector2(0.85, -3.65))
		print("Grill 2 collision distance: %.2f (want > 0.52)" % d_grill)
		if d_grill <= 0.52:
			print("FAIL: Chef1 walked through Grill 2!")
			_ok = false

		# Holding RAW_BOAR in front of Grill 2 must NOT silently drop it onto the floor!
		var raw_test := ItemEntity.new()
		raw_test.setup(ItemEntity.ItemKind.RAW_BOAR)
		_main.add_child(raw_test)
		_chef1._pickup_item(raw_test)
		var interact_res := _chef1.try_interact()
		var kept_item := (_chef1.held_item == raw_test)
		print("Grill 2 w/ RAW_BOAR: returned=%s (want false), kept_item=%s (want true)" % [interact_res, kept_item])
		if interact_res or not kept_item:
			print("FAIL: incompatible station interaction dropped held item!")
			_ok = false
		_chef1.reset_carried()

		# Drive Chef1 straight north into Booth 1 (-1.8, 0, 1.40) from front aisle
		_chef1.global_position = Vector3(-1.8, 0.0, 2.55)
		for _f in range(25):
			_chef1.velocity = Vector3(0.0, 0.0, -5.2)
			_chef1.move_and_slide()
		var d_booth := Vector2(_chef1.global_position.x, _chef1.global_position.z).distance_to(Vector2(-1.8, 1.40))
		print("Booth 1 collision distance: %.2f (want > 0.52)" % d_booth)
		if d_booth <= 0.52:
			print("FAIL: Chef1 walked through Booth 1!")
			_ok = false

		print("PASS:", _ok)
		quit(0 if _ok else 1)
		return true

	return false
