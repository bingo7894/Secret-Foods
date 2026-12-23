class_name OrderManager
extends Node

signal orders_changed(orders: Array)
signal order_fulfilled(order: Dictionary, payout: int, tip: int, streak: int)
signal order_failed(reason: String, penalty: int)
signal order_expired(order: Dictionary, penalty: int)

const MAX_ORDERS := 4
const EXPIRED_PENALTY := 15
const BURNT_PENALTY := 10

const RECIPES: Array = [
	{
		"recipe_id": "roasted_pop",
		"name": "Roasted Pop",
		"produce_id": "popcorn",
		"hint": "Chili → Corn",
		"required_tags": ["Roasted"],
		"base_reward": 40,
		"tip_bonus": 15,
		"duration": 42.0,
		"color": Color("#FF9B3D"),
	},
	{
		"recipe_id": "juicy_pop",
		"name": "Juicy Pop",
		"produce_id": "popcorn",
		"hint": "Chili → Corn + Cloud",
		"required_tags": ["Roasted", "Juicy"],
		"base_reward": 60,
		"tip_bonus": 20,
		"duration": 48.0,
		"color": Color("#4EB8FF"),
	},
	{
		"recipe_id": "tossed_pop",
		"name": "Tossed Pop",
		"produce_id": "popcorn",
		"hint": "Corn + Smack",
		"required_tags": ["Roasted", "Hand-Tossed"],
		"base_reward": 65,
		"tip_bonus": 20,
		"duration": 48.0,
		"color": Color("#7EE04C"),
	},
	{
		"recipe_id": "fresh_berry",
		"name": "Fresh Berry",
		"produce_id": "berry",
		"hint": "Cloud → Berry",
		"required_tags": ["Juicy"],
		"base_reward": 55,
		"tip_bonus": 18,
		"duration": 44.0,
		"color": Color("#F03855"),
	},
	{
		"recipe_id": "baked_berry",
		"name": "Baked Berry",
		"produce_id": "berry",
		"hint": "Berry + Chili Heat",
		"required_tags": ["Roasted"],
		"base_reward": 75,
		"tip_bonus": 22,
		"duration": 50.0,
		"color": Color("#FF6A3D"),
	},
	{
		"recipe_id": "bongo_berry",
		"name": "Bongo Berry",
		"produce_id": "berry",
		"hint": "Berry → Bongo Melon",
		"required_tags": ["Fizzy"],
		"base_reward": 85,
		"tip_bonus": 25,
		"duration": 54.0,
		"color": Color("#3BB373"),
	},
	{
		"recipe_id": "glazed_treat",
		"name": "Glazed Treat!",
		"produce_id": "",
		"hint": "Chomp Trap → Tap F!",
		"required_tags": ["Glazed"],
		"base_reward": 115,
		"tip_bonus": 35,
		"duration": 58.0,
		"color": Color("#FF6AD5"),
	},
	{
		"recipe_id": "deluxe_pop",
		"name": "Deluxe Pop!",
		"produce_id": "popcorn",
		"hint": "Corn + Cloud + Smack",
		"required_tags": ["Roasted", "Juicy", "Hand-Tossed"],
		"base_reward": 100,
		"tip_bonus": 30,
		"duration": 56.0,
		"color": Color("#FFD23F"),
	},
]

var active_orders: Array = []
var tip_streak: int = 0
var orders_served: int = 0
var orders_expired_count: int = 0
var is_running: bool = false
var shift_day: int = 1

var _next_order_id: int = 1
var _spawn_timer: float = 0.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.randomize()


func start_shift(day: int) -> void:
	shift_day = clampi(day, 1, StageCatalog.get_stage_count())
	var st := StageCatalog.get_stage(shift_day)
	active_orders.clear()
	tip_streak = 0
	orders_served = 0
	orders_expired_count = 0
	_next_order_id = 1
	is_running = true

	var opening: Array = st.get("opening_recipes", ["juicy_pop", "roasted_pop"])
	for rid: String in opening:
		_spawn_recipe_by_id(rid)

	_spawn_timer = _next_spawn_interval()
	emit_signal("orders_changed", active_orders)


func stop_shift() -> void:
	is_running = false


func _process(delta: float) -> void:
	if not is_running:
		return

	var changed := false
	for i in range(active_orders.size() - 1, -1, -1):
		var ord: Dictionary = active_orders[i]
		ord["time_left"] = maxf(0.0, float(ord["time_left"]) - delta)
		if float(ord["time_left"]) <= 0.0:
			active_orders.remove_at(i)
			orders_expired_count += 1
			tip_streak = 0
			changed = true
			emit_signal("order_expired", ord, EXPIRED_PENALTY)

	if active_orders.is_empty():
		_spawn_timer = minf(_spawn_timer, 0.8)

	_spawn_timer -= delta
	if _spawn_timer <= 0.0:
		if active_orders.size() < MAX_ORDERS:
			_spawn_random_recipe()
			changed = true
		_spawn_timer = _next_spawn_interval()

	if changed:
		emit_signal("orders_changed", active_orders)


func evaluate_delivery(tags: Array, value_bonus_mult: float, _chain_step: int, produce_id: String = "popcorn") -> Dictionary:
	if "Burnt" in tags:
		tip_streak = 0
		emit_signal("order_failed", "BURNT!", BURNT_PENALTY)
		return {
			"matched": false,
			"payout": 0,
			"tip": 0,
			"penalty": BURNT_PENALTY,
			"order_name": "",
			"reason": "BURNT! -$%d" % BURNT_PENALTY,
		}

	var best_idx: int = -1
	var best_req_count: int = -1
	var best_time_left: float = 9999.0

	for i in range(active_orders.size()):
		var ord: Dictionary = active_orders[i]
		var need_prod := str(ord.get("produce_id", ""))
		if need_prod != "" and need_prod != produce_id:
			continue
		var reqs: Array = ord["required_tags"]
		var all_met := true
		for req: String in reqs:
			if not (req in tags):
				all_met = false
				break
		if not all_met:
			continue

		var req_count := reqs.size()
		var t_left := float(ord["time_left"])
		if req_count > best_req_count or (req_count == best_req_count and t_left < best_time_left):
			best_idx = i
			best_req_count = req_count
			best_time_left = t_left

	if best_idx != -1:
		var matched_ord: Dictionary = active_orders[best_idx]
		active_orders.remove_at(best_idx)
		orders_served += 1

		var ratio := float(matched_ord["time_left"]) / maxf(1.0, float(matched_ord["max_time"]))
		var tip := 0
		if ratio >= 0.45:
			tip_streak = mini(tip_streak + 1, 4)
			tip = int(matched_ord["tip_bonus"]) + (tip_streak - 1) * 10
		else:
			tip_streak = 0
			tip = int(round(float(matched_ord["tip_bonus"]) * 0.35))

		var base_pay := int(round(float(matched_ord["base_reward"]) * maxf(1.0, value_bonus_mult)))
		var payout := base_pay + tip

		if active_orders.is_empty():
			_spawn_timer = 0.8

		emit_signal("order_fulfilled", matched_ord, payout, tip, tip_streak)
		emit_signal("orders_changed", active_orders)
		return {
			"matched": true,
			"payout": payout,
			"tip": tip,
			"penalty": 0,
			"order_name": str(matched_ord["name"]),
			"reason": "",
		}

	var missing_tag := "Roasted"
	if not active_orders.is_empty():
		var oldest: Dictionary = active_orders[0]
		var need_p := str(oldest.get("produce_id", ""))
		if need_p != "" and need_p != produce_id:
			missing_tag = need_p.capitalize()
		else:
			var reqs0: Array = oldest["required_tags"]
			for req: String in reqs0:
				if not (req in tags):
					missing_tag = req
					break

	tip_streak = 0
	emit_signal("order_failed", "WRONG ORDER!", 0)
	return {
		"matched": false,
		"payout": 0,
		"tip": 0,
		"penalty": 0,
		"order_name": "",
		"reason": "WRONG! Need %s" % missing_tag,
	}


func _next_spawn_interval() -> float:
	return maxf(9.0, 15.0 - float(shift_day - 1) * 1.2)


func _spawn_recipe_by_id(recipe_id: String) -> void:
	for r_var in RECIPES:
		var r: Dictionary = r_var
		if str(r["recipe_id"]) == recipe_id:
			_append_order_from_recipe(r)
			return


func _spawn_random_recipe() -> void:
	var st := StageCatalog.get_stage(shift_day)
	var pool: Array = st.get("recipe_pool", ["roasted_pop", "juicy_pop"])
	var chosen_id: String = str(pool[_rng.randi_range(0, pool.size() - 1)])
	_spawn_recipe_by_id(chosen_id)


func _append_order_from_recipe(r: Dictionary) -> void:
	var dur := float(r["duration"])
	var order := {
		"id": _next_order_id,
		"recipe_id": str(r["recipe_id"]),
		"name": str(r["name"]),
		"produce_id": str(r.get("produce_id", "")),
		"hint": str(r["hint"]),
		"required_tags": (r["required_tags"] as Array).duplicate(),
		"base_reward": int(r["base_reward"]),
		"tip_bonus": int(r["tip_bonus"]),
		"time_left": dur,
		"max_time": dur,
		"color": r["color"],
	}
	_next_order_id += 1
	active_orders.append(order)
