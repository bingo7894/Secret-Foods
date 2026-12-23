class_name GreenhouseEnvironment
extends Node3D

## Cozy Team17-style greenhouse environment:
## - Warm alternating wooden deck planks under the 5x5 table (high contrast against white Shy Cloud & Popcorn)
## - Soft sunlit meadow grass border + low-poly garden bushes + stone pavers
## - Slender timber greenhouse frame & high cross-beams placed behind/outside camera sightlines


var _grass_mat: StandardMaterial3D
var _seam_mat: StandardMaterial3D
var _plank_mat_a: StandardMaterial3D
var _plank_mat_b: StandardMaterial3D
var _curb_mat: StandardMaterial3D
var _bush_dark_mat: StandardMaterial3D
var _bush_light_mat: StandardMaterial3D
var _blossom_mat: StandardMaterial3D
var _stone_mat: StandardMaterial3D
var _beam_mat: StandardMaterial3D
var _trim_mat: StandardMaterial3D
var _wainscot_mat: StandardMaterial3D


func _ready() -> void:
	_grass_mat = _make_mat(Color("#69A34C"), 0.92)
	_seam_mat = _make_mat(Color("#4E311D"), 0.92)
	_plank_mat_a = _make_mat(Color("#B57A46"), 0.80)
	_plank_mat_b = _make_mat(Color("#9F6737"), 0.82)
	_curb_mat = _make_mat(Color("#7A4B2A"), 0.78)
	_bush_dark_mat = _make_mat(Color("#4E8E3B"), 0.88)
	_bush_light_mat = _make_mat(Color("#77B853"), 0.84)
	_blossom_mat = _make_mat(Color("#FFD56B"), 0.65)
	_stone_mat = _make_mat(Color("#B8AFA2"), 0.88)
	_beam_mat = _make_mat(Color("#8E5B37"), 0.72)
	_trim_mat = _make_mat(Color("#6E4427"), 0.76)
	_wainscot_mat = _make_mat(Color("#A87344"), 0.80)
	_build_grass_ground()
	_build_wooden_deck()
	_build_perimeter_bushes_and_stones()
	_build_greenhouse_frame()


func apply_biome(theme_id: String) -> void:
	var grass := Color("#69A34C")
	var seam := Color("#4E311D")
	var plank_a := Color("#B57A46")
	var plank_b := Color("#9F6737")
	var curb := Color("#7A4B2A")
	var bush_d := Color("#4E8E3B")
	var bush_l := Color("#77B853")
	var blossom := Color("#FFD56B")
	var blossom_emit := 0.0
	var stone := Color("#B8AFA2")
	var beam := Color("#8E5B37")
	var trim := Color("#6E4427")
	var wain := Color("#A87344")
	var sky_top := Color(0.42, 0.66, 0.85, 1)
	var sky_hor := Color(0.84, 0.90, 0.79, 1)
	var ground_hor := Color(0.65, 0.76, 0.54, 1)
	var key_col := Color(1.0, 0.91, 0.77, 1)
	var key_e := 0.95
	var rim_col := Color(1.0, 0.87, 0.69, 1)

	match theme_id:
		"river":
			grass = Color("#4C9E64")
			plank_a = Color("#C49A5A")
			plank_b = Color("#AE8447")
			curb = Color("#6B4E2E")
			bush_d = Color("#2E7D54")
			bush_l = Color("#57B87E")
			blossom = Color("#7AE8FF")
			sky_top = Color("#4FA8D8")
			sky_hor = Color("#CFEFF8")
			ground_hor = Color("#7BC499")
			key_col = Color(1.0, 0.95, 0.84, 1)
			key_e = 0.98
		"rooftop":
			grass = Color("#D8E8F5")
			seam = Color("#6E3A26")
			plank_a = Color("#C77952")
			plank_b = Color("#B36642")
			curb = Color("#874A30")
			bush_d = Color("#5D9448")
			bush_l = Color("#8CC264")
			blossom = Color("#FF8A5C")
			stone = Color("#DEC8B0")
			beam = Color("#9B5E3F")
			sky_top = Color("#525B9E")
			sky_hor = Color("#F5A375")
			ground_hor = Color("#E8B999")
			key_col = Color("#FFCB88")
			key_e = 1.02
			rim_col = Color("#FFB07A")
		"ice":
			grass = Color("#DFF0FA")
			seam = Color("#43617A")
			plank_a = Color("#7A9DB8")
			plank_b = Color("#698BA6")
			curb = Color("#4D6E8A")
			bush_d = Color("#9ECBE3")
			bush_l = Color("#E8F6FF")
			blossom = Color("#FFFFFF")
			blossom_emit = 0.6
			stone = Color("#BFD9EC")
			beam = Color("#5E809E")
			trim = Color("#3D5B75")
			wain = Color("#90B2CC")
			sky_top = Color("#5E98D4")
			sky_hor = Color("#DCEFFF")
			ground_hor = Color("#CFE8FA")
			key_col = Color("#EBF6FF")
			key_e = 0.92
			rim_col = Color("#A8DCFF")
		"volcano":
			grass = Color("#C84418")
			seam = Color("#241C1E")
			plank_a = Color("#4A4246")
			plank_b = Color("#3D363A")
			curb = Color("#2B2326")
			bush_d = Color("#3E3235")
			bush_l = Color("#5E433E")
			blossom = Color("#FF6A1A")
			blossom_emit = 2.2
			stone = Color("#5A4E52")
			beam = Color("#4A3532")
			trim = Color("#2F2120")
			wain = Color("#5A3E38")
			sky_top = Color("#3A1F38")
			sky_hor = Color("#D95E38")
			ground_hor = Color("#993820")
			key_col = Color("#FFB878")
			key_e = 1.05
			rim_col = Color("#FF743B")
		"carnival":
			grass = Color("#3D3261")
			seam = Color("#3A2128")
			plank_a = Color("#9B6746")
			plank_b = Color("#7A4B38")
			curb = Color("#5A2D42")
			bush_d = Color("#475E82")
			bush_l = Color("#705D9B")
			blossom = Color("#FFD23F")
			blossom_emit = 2.4
			stone = Color("#C4A9CF")
			beam = Color("#78485A")
			trim = Color("#4F2B3B")
			wain = Color("#8E5768")
			sky_top = Color("#1E2452")
			sky_hor = Color("#8A4F8F")
			ground_hor = Color("#523466")
			key_col = Color("#FFE0B2")
			key_e = 1.00
			rim_col = Color("#D29BFF")

	if _grass_mat: _grass_mat.albedo_color = grass
	if _seam_mat: _seam_mat.albedo_color = seam
	if _plank_mat_a: _plank_mat_a.albedo_color = plank_a
	if _plank_mat_b: _plank_mat_b.albedo_color = plank_b
	if _curb_mat: _curb_mat.albedo_color = curb
	if _bush_dark_mat: _bush_dark_mat.albedo_color = bush_d
	if _bush_light_mat: _bush_light_mat.albedo_color = bush_l
	if _stone_mat: _stone_mat.albedo_color = stone
	if _beam_mat: _beam_mat.albedo_color = beam
	if _trim_mat: _trim_mat.albedo_color = trim
	if _wainscot_mat: _wainscot_mat.albedo_color = wain
	if _blossom_mat:
		_blossom_mat.albedo_color = blossom
		_blossom_mat.emission_enabled = blossom_emit > 0.0
		_blossom_mat.emission = blossom
		_blossom_mat.emission_energy_multiplier = blossom_emit

	var parent := get_parent()
	if parent == null:
		return
	var we := parent.get_node_or_null("WorldEnvironment") as WorldEnvironment
	if we and we.environment and we.environment.sky and we.environment.sky.sky_material is ProceduralSkyMaterial:
		var sm := we.environment.sky.sky_material as ProceduralSkyMaterial
		sm.sky_top_color = sky_top
		sm.sky_horizon_color = sky_hor
		sm.ground_horizon_color = ground_hor
	var kl := parent.get_node_or_null("KeyLight") as DirectionalLight3D
	if kl:
		kl.light_color = key_col
		kl.light_energy = key_e
	var rl := parent.get_node_or_null("RimLight") as DirectionalLight3D
	if rl:
		rl.light_color = rim_col


func _make_mat(col: Color, rough: float = 0.85, metal: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	m.metallic = metal
	return m


func _build_grass_ground() -> void:
	var grass := MeshInstance3D.new()
	grass.name = "MeadowGrass"
	var pm := PlaneMesh.new()
	pm.size = Vector2(38.0, 38.0)
	grass.mesh = pm
	grass.position = Vector3(0.0, -0.06, 0.0)
	grass.material_override = _grass_mat
	add_child(grass)


func _build_wooden_deck() -> void:
	var deck_root := Node3D.new()
	deck_root.name = "WoodenDeck"
	add_child(deck_root)

	var deck_center := Vector3(0.30, 0.0, 0.75)
	var deck_w := 12.2
	var deck_d := 11.3

	# Dark timber seam sub-base so gaps between planks read crisply
	var sub_base := MeshInstance3D.new()
	var sb_mesh := BoxMesh.new()
	sb_mesh.size = Vector3(deck_w, 0.04, deck_d)
	sub_base.mesh = sb_mesh
	sub_base.position = deck_center + Vector3(0.0, -0.032, 0.0)
	sub_base.material_override = _seam_mat
	deck_root.add_child(sub_base)

	# Alternating warm wooden deck planks running horizontally (X axis)
	var plank_d := 0.56
	var gap := 0.028
	var pitch := plank_d + gap
	var count := int(floor((deck_d - 0.36) / pitch))
	var start_z := deck_center.z - (float(count - 1) * pitch) * 0.5

	for i in range(count):
		var plank := MeshInstance3D.new()
		var pm := BoxMesh.new()
		pm.size = Vector3(deck_w - 0.34, 0.038, plank_d)
		plank.mesh = pm
		plank.position = Vector3(deck_center.x, -0.019, start_z + float(i) * pitch)
		plank.material_override = _plank_mat_a if (i % 2 == 0) else _plank_mat_b
		deck_root.add_child(plank)

	# Beveled dark-wood perimeter deck curb framing the warm deck against green grass
	var curbh := 0.14
	var curb_w := 0.24
	var specs := [
		[deck_center + Vector3(0.0, 0.01, -deck_d * 0.5), Vector3(deck_w + curb_w, curbh, curb_w)],
		[deck_center + Vector3(0.0, 0.01,  deck_d * 0.5), Vector3(deck_w + curb_w, curbh, curb_w)],
		[deck_center + Vector3(-deck_w * 0.5, 0.01, 0.0), Vector3(curb_w, curbh, deck_d)],
		[deck_center + Vector3( deck_w * 0.5, 0.01, 0.0), Vector3(curb_w, curbh, deck_d)],
	]
	for sp in specs:
		var curb := MeshInstance3D.new()
		var cm := BoxMesh.new()
		cm.size = sp[1]
		curb.mesh = cm
		curb.position = sp[0]
		curb.material_override = _curb_mat
		deck_root.add_child(curb)


func _build_perimeter_bushes_and_stones() -> void:
	var deco_root := Node3D.new()
	deco_root.name = "GardenBorder"
	add_child(deco_root)

	var bush_dark := _bush_dark_mat
	var bush_light := _bush_light_mat
	var flower_mat := _blossom_mat
	var stone_mat := _stone_mat

	var bush_positions := [
		Vector3(-6.4, 0.0, -4.6), Vector3(-4.2, 0.0, -5.6), Vector3(-1.4, 0.0, -5.8),
		Vector3( 1.8, 0.0, -5.8), Vector3( 4.6, 0.0, -5.6), Vector3( 7.0, 0.0, -4.2),
		Vector3(-6.8, 0.0, -1.8), Vector3(-6.9, 0.0,  1.2), Vector3(-6.7, 0.0,  4.0),
		Vector3( 7.2, 0.0, -1.2), Vector3( 7.3, 0.0,  1.8), Vector3( 7.0, 0.0,  4.3),
	]
	for idx in range(bush_positions.size()):
		var b_pos: Vector3 = bush_positions[idx]
		var cluster := Node3D.new()
		cluster.position = b_pos
		deco_root.add_child(cluster)

		var main_s := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.72 if (idx % 2 == 0) else 0.58
		sm.height = sm.radius * 1.45
		sm.radial_segments = 10
		sm.rings = 7
		main_s.mesh = sm
		main_s.position = Vector3(0.0, sm.radius * 0.45, 0.0)
		main_s.material_override = bush_dark if (idx % 2 == 0) else bush_light
		cluster.add_child(main_s)

		var side_s := MeshInstance3D.new()
		var sm2 := SphereMesh.new()
		sm2.radius = 0.46
		sm2.height = 0.68
		sm2.radial_segments = 8
		sm2.rings = 6
		side_s.mesh = sm2
		side_s.position = Vector3(0.55 if (idx % 2 == 0) else -0.52, 0.24, 0.22)
		side_s.material_override = bush_light if (idx % 2 == 0) else bush_dark
		cluster.add_child(side_s)

		# Little cheerful garden blossoms on alternating bushes
		if idx % 3 == 0:
			var fl := MeshInstance3D.new()
			var fm := SphereMesh.new()
			fm.radius = 0.11
			fm.height = 0.14
			fl.mesh = fm
			fl.position = Vector3(0.18, 0.85, 0.28)
			fl.material_override = flower_mat
			cluster.add_child(fl)

	# Decorative stepping stones outside the back corners
	var stone_spots := [
		Vector3(-6.6, -0.02, 2.7), Vector3(-6.9, -0.02, 3.2),
		Vector3( 7.0, -0.02, 3.1), Vector3( 7.2, -0.02, 0.4),
	]
	for sp in stone_spots:
		var st := MeshInstance3D.new()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.42
		cyl.bottom_radius = 0.46
		cyl.height = 0.08
		cyl.radial_segments = 8
		st.mesh = cyl
		st.position = sp
		st.material_override = stone_mat
		deco_root.add_child(st)


func _build_greenhouse_frame() -> void:
	# Slender warm timber conservatory frame placed strictly along BACK & FAR SIDES so camera stays 100% unobstructed!
	var frame_root := Node3D.new()
	frame_root.name = "GreenhouseFrame"
	add_child(frame_root)

	var beam_mat := _beam_mat
	var trim_mat := _trim_mat

	var back_z := -4.90
	var left_x := -5.80
	var right_x := 6.40
	var top_y := 4.30

	# Back vertical timber posts
	for px in [left_x, -2.75, 0.30, 3.35, right_x]:
		var post := MeshInstance3D.new()
		var pm := BoxMesh.new()
		pm.size = Vector3(0.18, top_y, 0.18)
		post.mesh = pm
		post.position = Vector3(px, top_y * 0.5, back_z)
		post.material_override = beam_mat
		frame_root.add_child(post)

	# Low warm wainscoting rail along back edge
	var sill := MeshInstance3D.new()
	var sm := BoxMesh.new()
	sm.size = Vector3(right_x - left_x + 0.18, 0.14, 0.20)
	sill.mesh = sm
	sill.position = Vector3((left_x + right_x) * 0.5, 0.92, back_z)
	sill.material_override = trim_mat
	frame_root.add_child(sill)

	var baseboard := MeshInstance3D.new()
	var bbm := BoxMesh.new()
	bbm.size = Vector3(right_x - left_x + 0.18, 0.86, 0.14)
	baseboard.mesh = bbm
	baseboard.position = Vector3((left_x + right_x) * 0.5, 0.43, back_z)
	baseboard.material_override = _wainscot_mat
	frame_root.add_child(baseboard)

	# Back top eave beam
	var top_beam := MeshInstance3D.new()
	var tbm := BoxMesh.new()
	tbm.size = Vector3(right_x - left_x + 0.36, 0.22, 0.22)
	top_beam.mesh = tbm
	top_beam.position = Vector3((left_x + right_x) * 0.5, top_y, back_z)
	top_beam.material_override = beam_mat
	frame_root.add_child(top_beam)

	# Side mid-posts far outside camera view
	for sx in [left_x, right_x]:
		var side_post := MeshInstance3D.new()
		var spm := BoxMesh.new()
		spm.size = Vector3(0.18, top_y, 0.18)
		side_post.mesh = spm
		side_post.position = Vector3(sx, top_y * 0.5, 0.55)
		side_post.material_override = beam_mat
		frame_root.add_child(side_post)

		# Side top beam heading toward front (stopped before camera)
		var side_beam := MeshInstance3D.new()
		var sbm := BoxMesh.new()
		sbm.size = Vector3(0.20, 0.20, 6.20)
		side_beam.mesh = sbm
		side_beam.position = Vector3(sx, top_y, back_z + 3.10)
		side_beam.material_override = beam_mat
		frame_root.add_child(side_beam)

	# High subtle glasshouse overhead rafters (casts delicate cozy sunlit bars on deck!)
	for rx in [left_x + 1.5, -1.25, 1.85, right_x - 1.5]:
		var rafter := MeshInstance3D.new()
		var rm := BoxMesh.new()
		rm.size = Vector3(0.11, 0.12, 5.80)
		rafter.mesh = rm
		rafter.position = Vector3(rx, top_y + 0.05, back_z + 2.90)
		rafter.material_override = beam_mat
		frame_root.add_child(rafter)
