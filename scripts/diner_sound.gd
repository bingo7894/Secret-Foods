class_name DinerSound
extends Node

const SAMPLE_RATE := 22050

var _players: Array[AudioStreamPlayer] = []
var _next_p: int = 0
var _bgm_player: AudioStreamPlayer
var bgm_muted: bool = false

var _w_bonk: AudioStreamWAV
var _w_chop: AudioStreamWAV
var _w_sizzle: AudioStreamWAV
var _w_serve: AudioStreamWAV
var _w_mop: AudioStreamWAV
var _w_burn: AudioStreamWAV
var _w_alert: AudioStreamWAV
var _w_busted: AudioStreamWAV
var _w_pass: AudioStreamWAV
var _w_grind: AudioStreamWAV
var _w_hide: AudioStreamWAV
var _w_soda: AudioStreamWAV
var _w_radio: AudioStreamWAV
var _w_sign: AudioStreamWAV


func _ready() -> void:
	for i in range(6):
		var p := AudioStreamPlayer.new()
		p.volume_db = -6.0
		add_child(p)
		_players.append(p)

	_w_bonk = _make_tone(290.0, 0.24, 0.65, 0.35, 1.9)
	_w_chop = _make_tone(420.0, 0.08, 0.45, 0.45, 0.55)
	_w_sizzle = _make_noise(0.26, 0.35)
	_w_serve = _make_arp([523.25, 659.25, 783.99], 0.08, 0.44)
	_w_mop = _make_noise(0.18, 0.32)
	_w_burn = _make_noise(0.32, 0.48)
	_w_alert = _make_arp([740.0, 987.77], 0.09, 0.52)
	_w_busted = _make_arp([440.0, 329.63, 220.0], 0.18, 0.55)
	_w_pass = _make_arp([523.25, 659.25, 783.99, 1046.5], 0.10, 0.48)
	_w_grind = _make_arp([140.0, 185.0, 155.0, 210.0, 165.0], 0.08, 0.45)
	_w_hide = _make_tone(180.0, 0.14, 0.50, 0.40, 0.65)
	_w_soda = _make_arp([587.33, 783.99, 1046.5, 1318.5], 0.055, 0.38)
	_w_radio = _make_arp([392.0, 523.25, 440.0, 659.25], 0.075, 0.36)
	_w_sign = _make_tone(520.0, 0.07, 0.42, 0.50, 0.45)

	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.volume_db = -19.0
	var bgm := _make_arp([220.0, 261.63, 329.63, 261.63, 246.94, 293.66, 392.0, 293.66], 0.32, 0.22)
	bgm.loop_mode = AudioStreamWAV.LOOP_FORWARD
	bgm.loop_end = bgm.data.size() / 2
	_bgm_player.stream = bgm
	add_child(_bgm_player)
	if not OS.has_feature("web"):
		_bgm_player.play()


func _input(event: InputEvent) -> void:
	if _bgm_player == null or bgm_muted:
		return
	if not _bgm_player.playing and (event is InputEventKey or event is InputEventMouseButton):
		if event.is_pressed():
			_bgm_player.play()


func play_bonk() -> void: _play(_w_bonk, 1.0, -2.5)
func play_chop() -> void: _play(_w_chop, 1.0, -5.0)
func play_sizzle() -> void: _play(_w_sizzle, 1.25, -7.0)
func play_serve() -> void: _play(_w_serve, 1.0, -4.0)
func play_mop() -> void: _play(_w_mop, 1.5, -7.0)
func play_incinerate() -> void: _play(_w_burn, 0.72, -4.5)
func play_alert() -> void: _play(_w_alert, 1.0, -3.0)
func play_busted() -> void: _play(_w_busted, 1.0, -3.0)
func play_pass() -> void: _play(_w_pass, 1.0, -4.0)
func play_grind() -> void: _play(_w_grind, 1.0, -4.0)
func play_hide() -> void: _play(_w_hide, 1.0, -4.5)
func play_soda() -> void: _play(_w_soda, 1.0, -4.5)
func play_radio() -> void: _play(_w_radio, 1.0, -5.0)
func play_sign() -> void: _play(_w_sign, 1.0, -5.0)


func toggle_bgm() -> bool:
	bgm_muted = not bgm_muted
	if _bgm_player:
		_bgm_player.stream_paused = bgm_muted
	return bgm_muted


func _play(stream: AudioStreamWAV, pitch: float, db: float) -> void:
	if stream == null or _players.is_empty():
		return
	var p := _players[_next_p]
	_next_p = (_next_p + 1) % _players.size()
	p.stream = stream
	p.pitch_scale = pitch
	p.volume_db = db
	p.play()


func _make_tone(freq: float, dur: float, amp: float, tri_mix: float, pitch_end_mult: float) -> AudioStreamWAV:
	var n := int(SAMPLE_RATE * dur)
	var data := PackedByteArray()
	data.resize(n * 2)
	var ph := 0.0
	for i in range(n):
		var t := float(i) / float(n)
		ph += TAU * lerpf(freq, freq * pitch_end_mult, t) / float(SAMPLE_RATE)
		var env := minf(1.0, t / 0.025) * exp(-t * 5.0)
		var s := (sin(ph) * (1.0 - tri_mix) + (2.0 / PI) * asin(sin(ph)) * tri_mix) * env * amp
		data.encode_s16(i * 2, clampi(int(s * 32767.0), -32768, 32767))
	return _wrap(data)


func _make_noise(dur: float, amp: float) -> AudioStreamWAV:
	var n := int(SAMPLE_RATE * dur)
	var data := PackedByteArray()
	data.resize(n * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 77
	var lp := 0.0
	for i in range(n):
		var t := float(i) / float(n)
		var env := minf(1.0, t / 0.05) * exp(-t * 5.5)
		lp = lerpf(lp, rng.randf_range(-1.0, 1.0), 0.30)
		data.encode_s16(i * 2, clampi(int(lp * env * amp * 32767.0), -32768, 32767))
	return _wrap(data)


func _make_arp(freqs: Array, note_dur: float, amp: float) -> AudioStreamWAV:
	var ns := int(SAMPLE_RATE * note_dur)
	var data := PackedByteArray()
	data.resize(ns * freqs.size() * 2)
	var ph := 0.0
	for ni in range(freqs.size()):
		var f: float = float(freqs[ni])
		for i in range(ns):
			var t := float(i) / float(ns)
			ph += TAU * f / float(SAMPLE_RATE)
			var env := minf(1.0, t / 0.04) * exp(-t * 3.8)
			var s := (sin(ph) * 0.78 + (2.0 / PI) * asin(sin(ph)) * 0.22) * env * amp
			data.encode_s16((ni * ns + i) * 2, clampi(int(s * 32767.0), -32768, 32767))
	return _wrap(data)


func _wrap(pcm: PackedByteArray) -> AudioStreamWAV:
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = SAMPLE_RATE
	w.stereo = false
	w.data = pcm
	return w
