class_name SoundSynth
extends Node

const SAMPLE_RATE := 22050
const PENTATONIC_RATIOS: Array[float] = [
	1.0, 1.122, 1.260, 1.498, 1.682, 2.0, 2.245, 2.520, 2.997
]

var _players: Array[AudioStreamPlayer] = []
var _next_player: int = 0

var _wav_bell: AudioStreamWAV
var _wav_sneeze: AudioStreamWAV
var _wav_pop: AudioStreamWAV
var _wav_paddle: AudioStreamWAV
var _wav_score: AudioStreamWAV
var _wav_pass: AudioStreamWAV
var _wav_fail: AudioStreamWAV
var _wav_throw: AudioStreamWAV
var _wav_catch: AudioStreamWAV
var _wav_crash: AudioStreamWAV
var _wav_order_fail: AudioStreamWAV
var _wav_blower: AudioStreamWAV
var _wav_spark: AudioStreamWAV
var _wav_tape: AudioStreamWAV
var _wav_cat: AudioStreamWAV
var _bgm_player: AudioStreamPlayer
var bgm_muted: bool = false


func _ready() -> void:
	for i in range(6):
		var p := AudioStreamPlayer.new()
		p.volume_db = -6.0
		add_child(p)
		_players.append(p)

	_wav_bell = _make_tone_wav(880.0, 0.42, 0.45, 0.25)
	_wav_sneeze = _make_puff_wav(0.24, 0.42)
	_wav_pop = _make_tone_wav(392.0, 0.14, 0.45, 0.35, 1.45)
	_wav_paddle = _make_tone_wav(310.0, 0.13, 0.50, 0.50, 1.85)
	_wav_score = _make_tone_wav(587.33, 0.28, 0.44, 0.20, 1.05)
	_wav_pass = _make_arpeggio_wav([523.25, 659.25, 783.99, 1046.5], 0.11, 0.42)
	_wav_fail = _make_arpeggio_wav([330.0, 261.63], 0.19, 0.40)
	_wav_throw = _make_tone_wav(260.0, 0.14, 0.36, 0.35, 2.2)
	_wav_catch = _make_arpeggio_wav([523.25, 783.99], 0.08, 0.38)
	_wav_crash = _make_puff_wav(0.28, 0.55)
	_wav_order_fail = _make_arpeggio_wav([240.0, 196.0], 0.14, 0.42)
	_wav_blower = _make_puff_wav(0.32, 0.38)
	_wav_spark = _make_arpeggio_wav([659.25, 880.0, 1046.5], 0.06, 0.35)
	_wav_tape = _make_tone_wav(460.0, 0.09, 0.42, 0.4, 0.72)
	_wav_cat = _make_tone_wav(520.0, 0.24, 0.36, 0.35, 0.65)

	# Lightweight looping cozy marimba BGM
	_bgm_player = AudioStreamPlayer.new()
	_bgm_player.volume_db = -18.0
	_bgm_player.stream = _make_bgm_wav()
	add_child(_bgm_player)
	_bgm_player.play()


func play_bell() -> void:
	_play(_wav_bell, 1.0, -4.0)


func play_sneeze() -> void:
	_play(_wav_sneeze, 1.0, -5.0)


func play_pop(chain_step: int = 1) -> void:
	_play(_wav_pop, _ratio_for_chain(chain_step), -6.5)


func play_paddle(chain_step: int = 1) -> void:
	_play(_wav_paddle, _ratio_for_chain(chain_step), -4.5)


func play_score(chain_step: int = 1) -> void:
	_play(_wav_score, _ratio_for_chain(chain_step), -5.0)


func play_day_result(passed: bool) -> void:
	if passed:
		_play(_wav_pass, 1.0, -4.0)
	else:
		_play(_wav_fail, 1.0, -5.0)


func play_throw() -> void:
	_play(_wav_throw, 1.0, -6.0)


func play_catch() -> void:
	_play(_wav_catch, 1.0, -5.0)


func play_crash() -> void:
	_play(_wav_crash, 0.82, -3.5)


func play_order_fail() -> void:
	_play(_wav_order_fail, 1.0, -5.0)


func play_blower() -> void:
	_play(_wav_blower, 1.15, -5.0)


func play_spark() -> void:
	_play(_wav_spark, 1.0, -5.5)


func play_tape() -> void:
	_play(_wav_tape, 1.0, -5.0)


func play_cat() -> void:
	_play(_wav_cat, 1.0, -5.5)


func set_bgm_muted(muted: bool) -> void:
	bgm_muted = muted
	if _bgm_player:
		_bgm_player.stream_paused = muted


func toggle_bgm() -> bool:
	set_bgm_muted(not bgm_muted)
	return bgm_muted


func _make_bgm_wav() -> AudioStreamWAV:
	# Gentle looping cozy 8-note pentatonic marimba groove
	var freqs: Array = [261.63, 329.63, 392.00, 329.63, 293.66, 392.00, 440.00, 392.00]
	var wav := _make_arpeggio_wav(freqs, 0.34, 0.22)
	wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
	wav.loop_end = wav.data.size() / 2
	return wav


func _ratio_for_chain(chain_step: int) -> float:
	var idx := clampi(chain_step - 1, 0, PENTATONIC_RATIOS.size() - 1)
	return PENTATONIC_RATIOS[idx]


func _play(stream: AudioStreamWAV, pitch: float, volume_db: float) -> void:
	if stream == null or _players.is_empty():
		return
	var p := _players[_next_player]
	_next_player = (_next_player + 1) % _players.size()
	p.stream = stream
	p.pitch_scale = pitch
	p.volume_db = volume_db
	p.play()


func _make_tone_wav(freq: float, duration: float, amp: float, tri_mix: float = 0.2, pitch_rise: float = 1.0) -> AudioStreamWAV:
	var samples := int(SAMPLE_RATE * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	var phase := 0.0
	for i in range(samples):
		var t := float(i) / float(samples)
		var f := lerpf(freq, freq * pitch_rise, t)
		phase += TAU * f / float(SAMPLE_RATE)
		var env := minf(1.0, t / 0.03) * exp(-t * 5.2)
		var s_sine := sin(phase)
		var s_tri := (2.0 / PI) * asin(sin(phase))
		var sample := (s_sine * (1.0 - tri_mix) + s_tri * tri_mix) * env * amp
		var pcm := clampi(int(sample * 32767.0), -32768, 32767)
		data.encode_s16(i * 2, pcm)
	return _wrap_wav(data)


func _make_puff_wav(duration: float, amp: float) -> AudioStreamWAV:
	var samples := int(SAMPLE_RATE * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	var lp := 0.0
	for i in range(samples):
		var t := float(i) / float(samples)
		var env := minf(1.0, t / 0.06) * exp(-t * 6.5)
		var white := rng.randf_range(-1.0, 1.0)
		lp = lerpf(lp, white, 0.28)
		var sample := lp * env * amp
		var pcm := clampi(int(sample * 32767.0), -32768, 32767)
		data.encode_s16(i * 2, pcm)
	return _wrap_wav(data)


func _make_arpeggio_wav(freqs: Array, note_dur: float, amp: float) -> AudioStreamWAV:
	var note_samples := int(SAMPLE_RATE * note_dur)
	var total_samples := note_samples * freqs.size()
	var data := PackedByteArray()
	data.resize(total_samples * 2)
	var phase := 0.0
	for ni in range(freqs.size()):
		var f: float = float(freqs[ni])
		for i in range(note_samples):
			var t := float(i) / float(note_samples)
			phase += TAU * f / float(SAMPLE_RATE)
			var env := minf(1.0, t / 0.05) * exp(-t * 3.8)
			var sample := (sin(phase) * 0.75 + (2.0 / PI) * asin(sin(phase)) * 0.25) * env * amp
			var pcm := clampi(int(sample * 32767.0), -32768, 32767)
			data.encode_s16((ni * note_samples + i) * 2, pcm)
	return _wrap_wav(data)


func _wrap_wav(pcm_data: PackedByteArray) -> AudioStreamWAV:
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.stereo = false
	wav.data = pcm_data
	return wav
