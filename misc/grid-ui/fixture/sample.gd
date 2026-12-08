extends Node2D
## Grid UI: пример учебного проекта / sample learning project.

@export var player_speed: float = 240.0
@export var course_title: String = "Мой первый проект"

var score: int = 0

func _ready() -> void:
	print("Grid UI: проект готов")

func add_points(amount: int) -> void:
	score += amount
	print("Результат: ", score)
