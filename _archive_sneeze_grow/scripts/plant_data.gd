class_name PlantData
extends Resource

enum StimulusType { NONE, HEAT, WATER, SOUND, IMPACT, POLLEN }
enum PreviewShape { LINE_ARC, SPREAD_3, AOE_3X3 }

@export var id: String = ""
@export var display_name: String = ""
@export var input_stimulus: StimulusType = StimulusType.NONE
@export var output_stimulus: StimulusType = StimulusType.NONE
@export var preview_shape: PreviewShape = PreviewShape.LINE_ARC
@export var action_range: int = 2
@export var max_charges: int = 3
@export var cost: int = 30
@export var base_value: int = 20
@export var accent_color: Color = Color.WHITE
@export var model_path: String = ""
@export var float_height: float = 0.0
@export var arc_height: float = 0.85
