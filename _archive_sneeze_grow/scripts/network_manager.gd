class_name NetworkManager
extends Node

signal connection_status_changed(status_text: String, is_connected: bool)

const DEFAULT_PORT := 7777
const MAX_PLAYERS := 4

var peer: ENetMultiplayerPeer = null
var is_online: bool = false
var remote_players: Dictionary = {}  # peer_id -> PlayerController
var _grid_manager: GridManager
var _wave_manager: WaveManager
var _sync_timer: float = 0.0


func _ready() -> void:
	_grid_manager = get_parent().get_node_or_null("GridManager") as GridManager
	_wave_manager = get_parent().get_node_or_null("WaveManager") as WaveManager
	multiplayer.peer_connected.connect(_on_peer_connected)
	multiplayer.peer_disconnected.connect(_on_peer_disconnected)
	multiplayer.connected_to_server.connect(_on_connected_to_server)
	multiplayer.connection_failed.connect(_on_connection_failed)


func host_game(port: int = DEFAULT_PORT) -> Error:
	leave_game()
	peer = ENetMultiplayerPeer.new()
	var err := peer.create_server(port, MAX_PLAYERS - 1)
	if err != OK:
		peer = null
		emit_signal("connection_status_changed", "Host failed (error %d)" % err, false)
		return err
	multiplayer.multiplayer_peer = peer
	is_online = true
	emit_signal("connection_status_changed", "HOSTING :%d (1/%d)" % [port, MAX_PLAYERS], true)
	return OK


func join_game(ip: String = "127.0.0.1", port: int = DEFAULT_PORT) -> Error:
	leave_game()
	peer = ENetMultiplayerPeer.new()
	var err := peer.create_client(ip, port)
	if err != OK:
		peer = null
		emit_signal("connection_status_changed", "Join failed (error %d)" % err, false)
		return err
	multiplayer.multiplayer_peer = peer
	emit_signal("connection_status_changed", "Connecting to %s:%d..." % [ip, port], false)
	return OK


func leave_game() -> void:
	for pid in remote_players.keys():
		var rp: Node = remote_players[pid]
		if is_instance_valid(rp):
			rp.queue_free()
	remote_players.clear()
	if peer != null:
		peer.close()
		peer = null
	multiplayer.multiplayer_peer = OfflineMultiplayerPeer.new()
	is_online = false
	emit_signal("connection_status_changed", "OFFLINE (Local 1–2P)", false)


func _process(delta: float) -> void:
	if not is_online:
		return
	_sync_timer += delta
	if _sync_timer >= 0.05:
		_sync_timer = 0.0
		var p1 := get_parent().get_node_or_null("Player1") as Node3D
		if p1:
			rpc_sync_player_transform.rpc(multiplayer.get_unique_id(), p1.global_position, p1.rotation.y)


func _on_peer_connected(id: int) -> void:
	_spawn_remote_player(id)
	if _wave_manager:
		_wave_manager.set_player_count(mini(MAX_PLAYERS, 1 + remote_players.size()))
	emit_signal("connection_status_changed", "Connected (%d players)" % (1 + remote_players.size()), true)


func _on_peer_disconnected(id: int) -> void:
	if remote_players.has(id):
		var rp: Node = remote_players[id]
		if is_instance_valid(rp):
			rp.queue_free()
		remote_players.erase(id)
	if _wave_manager:
		_wave_manager.set_player_count(maxi(1, 1 + remote_players.size()))
	emit_signal("connection_status_changed", "Peer left (%d players)" % (1 + remote_players.size()), is_online)


func _on_connected_to_server() -> void:
	is_online = true
	emit_signal("connection_status_changed", "JOINED HOST!", true)


func _on_connection_failed() -> void:
	leave_game()
	emit_signal("connection_status_changed", "Connection failed!", false)


func _spawn_remote_player(peer_id: int) -> void:
	if remote_players.has(peer_id):
		return
	var p := PlayerController.new()
	p.name = "RemotePlayer_%d" % peer_id
	p.player_index = clampi(remote_players.size() + 1, 1, 3)
	p.grid_manager = _grid_manager
	p.position = Vector3(float(p.player_index) * 1.1, 0.0, 3.25)
	get_parent().add_child(p)
	remote_players[peer_id] = p


@rpc("any_peer", "unreliable_ordered")
func rpc_sync_player_transform(peer_id: int, pos: Vector3, yaw: float) -> void:
	if remote_players.has(peer_id):
		var rp: Node3D = remote_players[peer_id]
		if is_instance_valid(rp):
			rp.global_position = pos
			rp.rotation.y = yaw


@rpc("any_peer", "call_local", "reliable")
func rpc_ring_bell() -> void:
	if _grid_manager:
		_grid_manager.request_ring_bell()


@rpc("any_peer", "call_local", "reliable")
func rpc_poke_plant(cell: Vector2i) -> void:
	if _grid_manager:
		_grid_manager.request_poke_plant(cell)


@rpc("any_peer", "call_local", "reliable")
func rpc_rotate_plant(cell: Vector2i, clockwise: bool) -> void:
	if _grid_manager:
		_grid_manager.request_rotate_plant(cell, clockwise)
