extends Node3D

## Phase 0 preview script demonstrating Sneeze & Grow's No-Rig Squash-Stretch
## animation pipeline driven strictly by Godot Tween from the plant's base pivot.

@export var breathe_scale_delta: float = 0.04
@export var breathe_duration: float = 0.9
@export var sneeze_interval: float = 3.2

var _time: float = 0.0
var _is_sneezing: bool = false
var _base_scale: Vector3 = Vector3.ONE
var _base_rot_x: float = 0.0


func _ready() -> void:
	_base_scale = scale
	_base_rot_x = rotation.x


func _process(delta: float) -> void:
	if _is_sneezing:
		return
	_time += delta
	var wave: float = sin(_time * (TAU / (breathe_duration * 2.0)))
	scale = Vector3(
		_base_scale.x * (1.0 - wave * breathe_scale_delta * 0.5),
		_base_scale.y * (1.0 + wave * breathe_scale_delta),
		_base_scale.z * (1.0 - wave * breathe_scale_delta * 0.5)
	)
	if _time >= sneeze_interval:
		_time = 0.0
		_play_sneeze_preview()


func _play_sneeze_preview() -> void:
	_is_sneezing = true
	var tw := create_tween()
	# Anticipation (0.22s): lean back (+X rotation tilts top backward away from +Z forward), puff tall
	tw.set_parallel(true)
	tw.tween_property(self, "scale", Vector3(0.86, 1.24, 0.86), 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "rotation:x", _base_rot_x - 0.24, 0.22).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)

	# Sneeze snap (0.09s): snap forward (+Z), squash wide
	tw.chain().set_parallel(true)
	tw.tween_property(self, "scale", Vector3(1.26, 0.72, 1.26), 0.09).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "rotation:x", _base_rot_x + 0.34, 0.09).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)

	# Recovery bounce (0.35s)
	tw.chain().set_parallel(true)
	tw.tween_property(self, "scale", _base_scale, 0.35).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "rotation:x", _base_rot_x, 0.30).set_trans(Tween.TRANS_SPRING).set_ease(Tween.EASE_OUT)

	tw.chain().tween_callback(func() -> void: _is_sneezing = false)
