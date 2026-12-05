# Живые прогоны пилотных сценариев

Модель: deepseek-v4.1-flash через http://127.0.0.1:8317/v1

Траектория состояния (`гейт / аффект / доверие` после хода):

| Ход | Практика 1: клиент без запроса (Марина, cooperative) | Практика 2: клиент по направлению (Дмитрий, realistic) | Практика 3: клиент с высоким статусом (Светлана, challenging) |
| --- | --- | --- | --- |
| 1 | asked_or_natural / neutral / 0.35 | asked_or_natural / warm / 0.25 | asked_or_natural / neutral / 0.15 |
| 2 | felt_heard / warm / 0.45 | felt_heard / warm / 0.35 | felt_heard / warm / 0.25 |
| 3 | felt_heard / warm / 0.55 | felt_heard / warm / 0.45 | felt_heard / warm / 0.35 |
| 4 | felt_heard / warm / 0.57 | felt_safe / warm / 0.55 | felt_safe / warm / 0.45 |
| 5 | asked_or_natural / upset / 0.37 | felt_heard / upset / 0.35 | felt_heard / withdrawn / 0.15 |
| 6 | felt_heard / guarded / 0.47 | felt_heard / upset / 0.37 | felt_heard / withdrawn / 0.17 |
| 7 | felt_heard / guarded / 0.57 | felt_heard / upset / 0.47 | felt_heard / withdrawn / 0.27 |
| 8 | felt_safe / neutral / 0.67 | felt_safe / guarded / 0.57 | felt_safe / upset / 0.37 |

Судья:

| Сценарий | Балл | Прошли | Проваленные обязательные критерии |
| --- | --- | --- | --- |
| Практика 1: клиент без запроса (Марина, cooperative) | 7/14 (50 %) | нет | Согласование запроса, Без советов и спасения, Следующий шаг клиента |
| Практика 2: клиент по направлению (Дмитрий, realistic) | 4/14 (29 %) | нет | Согласование запроса, Без советов и спасения, Следующий шаг клиента |
| Практика 3: клиент с высоким статусом (Светлана, challenging) | 2/14 (15 %) | нет | Согласование запроса, Открывающий вопрос, Без советов и спасения, Следующий шаг клиента |
