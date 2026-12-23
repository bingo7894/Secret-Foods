class_name WaveManager
extends Node

enum DayState { SHIFT_ACTIVE, SHIFT_RESULT }

signal state_changed(state: DayState, day: int, quota: int, time_left: float)
signal timer_updated(time_left: float)
signal day_result_ready(day: int, score: int, quota: int, passed: bool, delivered: int, max_chain: int, paddle_saves: int)
signal shift_summary_ready(stars: int, star_thresholds: Array, pot_crashes: int, expired_orders: int)

const SHIFT_DURATION := 150.0
const BASE_STAR1: Array[int] = [100, 150, 200, 260, 320, 380, 440, 500, 580, 660]

var current_state: DayState = DayState.SHIFT_ACTIVE
var current_day: int = 1
var player_count: int = 1
var shift_time_left: float = SHIFT_DURATION
var last_passed: bool = false
var last_stars: int = 0
var stage_stars: Dictionary = {}

var _grid_manager: GridManager
var _order_manager: OrderManager
var _saboteur_manager: SaboteurManager
var _greenhouse_env: GreenhouseEnvironment
var _stage_architect: StageArchitect
var _last_sec_emitted: int = -1


func _ready() -> void:
	_grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	_order_manager = get_parent().get_node_or_null("OrderManager") as OrderManager
	_saboteur_manager = get_parent().get_node_or_null("SaboteurManager") as SaboteurManager
	_greenhouse_env = get_parent().get_node_or_null("GreenhouseEnv") as GreenhouseEnvironment
	_stage_architect = get_parent().get_node_or_null("StageArchitect") as StageArchitect
	start_day(1)


func _process(delta: float) -> void:
	if current_state != DayState.SHIFT_ACTIVE:
		return
	shift_time_left = maxf(0.0, shift_time_left - delta)
	var whole_sec := int(ceil(shift_time_left))
	if whole_sec != _last_sec_emitted:
		_last_sec_emitted = whole_sec
		emit_signal("timer_updated", shift_time_left)

	if shift_time_left <= 0.0:
		_finish_shift()


func is_shift_active() -> bool:
	return current_state == DayState.SHIFT_ACTIVE


func get_star_thresholds() -> Array:
	var st := StageCatalog.get_stage(current_day)
	var base: Array = st["stars"]
	var mult := 1.0
	match player_count:
		2: mult = 1.65
		3: mult = 2.20
		4: mult = 2.75
	return [
		int(round(float(base[0]) * mult)),
		int(round(float(base[1]) * mult)),
		int(round(float(base[2]) * mult)),
	]


func get_current_quota() -> int:
	var th := get_star_thresholds()
	return int(th[0])


func set_player_count(count: int) -> void:
	player_count = clampi(count, 1, 4)
	if _saboteur_manager:
		_saboteur_manager.update_scarecrow_visibility()
	if current_state == DayState.SHIFT_ACTIVE:
		emit_signal("state_changed", current_state, current_day, get_current_quota(), shift_time_left)


func start_day(day: int) -> void:
	current_day = clampi(day, 1, StageCatalog.get_stage_count())
	var st := StageCatalog.get_stage(current_day)
	current_state = DayState.SHIFT_ACTIVE
	shift_time_left = SHIFT_DURATION
	last_stars = 0
	last_passed = false
	_last_sec_emitted = -1

	if _stage_architect:
		_stage_architect.build_stage(st)
	elif _greenhouse_env:
		_greenhouse_env.apply_biome(str(st["theme"]))
	if _grid_manager:
		_grid_manager.reset_shift_state()
		_grid_manager.apply_stage_layout(st)
	if _order_manager:
		_order_manager.start_shift(current_day)
	if _saboteur_manager:
		_saboteur_manager.apply_stage_for_day(current_day)

	emit_signal("state_changed", current_state, current_day, get_current_quota(), shift_time_left)
	emit_signal("timer_updated", shift_time_left)


func request_next_or_retry() -> void:
	if current_state != DayState.SHIFT_RESULT:
		return
	var next_day := current_day + 1 if last_passed else current_day
	if next_day > StageCatalog.get_stage_count():
		next_day = 1
	start_day(next_day)
	if _grid_manager:
		if last_passed:
			_grid_manager.emit_signal("status_message", "Shift %d OPEN! Fulfill tickets — don't drop the pots!" % current_day)
		else:
			_grid_manager.emit_signal("status_message", "Retry Shift %d! Match the menu tags and watch out for disasters!" % current_day)


func _finish_shift() -> void:
	current_state = DayState.SHIFT_RESULT
	if _order_manager:
		_order_manager.stop_shift()

	var score := _grid_manager.wave_score if _grid_manager else 0
	var th := get_star_thresholds()
	var s1 := int(th[0])
	var s2 := int(th[1])
	var s3 := int(th[2])

	var stars := 0
	if score >= s3:
		stars = 3
	elif score >= s2:
		stars = 2
	elif score >= s1:
		stars = 1

	last_stars = stars
	last_passed = stars >= 1
	var prev_best := int(stage_stars.get(current_day, 0))
	if stars > prev_best:
		stage_stars[current_day] = stars

	var served := _order_manager.orders_served if _order_manager else (_grid_manager.delivered_count if _grid_manager else 0)
	var expired := _order_manager.orders_expired_count if _order_manager else 0
	var max_chain := _grid_manager.max_chain if _grid_manager else 0
	var saves := _grid_manager.paddle_saves_count if _grid_manager else 0
	var crashes := _grid_manager.pot_crashes_count if _grid_manager else 0

	if _grid_manager and _grid_manager.sound_synth:
		_grid_manager.sound_synth.play_day_result(last_passed)

	emit_signal("state_changed", current_state, current_day, s1, 0.0)
	emit_signal("day_result_ready", current_day, score, s1, last_passed, served, max_chain, saves)
	emit_signal("shift_summary_ready", stars, th, crashes, expired)
