# Заставка журнала

При открытии вкладки трекер ищет установленную игру в библиотеках Steam и стандартных папках GOG. Для другого пути задайте переменную окружения `WITCHER3_DIR` с путём к корню игры перед запуском сервера. Если подходящего ролика или русской дорожки нет, журнал открывается как обычно.

При открытии или перезагрузке страницы (F5) автоматически проигрываются первые две фразы эпизода из Белого Сада. На 13,1 секунды видео и звук плавно затихают. Чтение сохранения и кнопка «Обновить» заставку не запускают.

Заставка заполняет всю вкладку с сохранением пропорций. Часть изображения по краям обрезается в зависимости от формы окна. Двойной щелчок по видео включает или выключает полноэкранный режим. После заставки журнал возвращается в исходное окно.

По умолчанию звук воспроизводится в браузере. Если браузер ждёт первого нажатия, локальный сервер Windows запускает системный SoundPlayer через Windows PowerShell. В этом режиме отключить звук можно значком динамика внизу слева. Выключение звука вкладки действует только на звук самого браузера. Закрытие страницы или перезагрузка останавливает прежнее воспроизведение. Если звук недоступен, видео идёт с субтитрами без ожидания нажатия.

Сервер читает индекс и две записи из `content/content0/bundles/movies.bundle`. Видео MPEG-1, оригинальные субтитры и звук остаются на компьютере. Из ADX берутся фронтальные и тыловые каналы и русская речь вместо исходного центрального канала. Стереодорожка воспроизводится из памяти. Для системного плеера сервер выдаёт одноразовый идентификатор на 10 секунд и принимает только запрос с той же страницы. Моды и дополнительные проигрыватели не нужны.

## Сборка декодера

Готовый модуль находится в `public/scripts/recap.wasm`. Для пересборки нужны Node.js 22+ и Zig 0.14.1 в PATH. В папке `scripts/recap` выполните `node build.cjs`. Скрипт проверяет SHA-256 исходника [PL_MPEG](https://github.com/phoboslab/pl_mpeg/tree/c871f2be022ece7ef4f64230b4fb8e1fb9eb6023) и адаптирует декодер к 11-битным коэффициентам DC расширения TMPGEXS. Модуль рассчитан только на эту заставку.

## PL_MPEG — MIT License

Copyright (c) Dominic Szablewski

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
