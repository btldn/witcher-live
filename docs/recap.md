# Заставка журнала

При открытии вкладки трекер ищет установленную игру в библиотеках Steam и стандартных папках GOG. Для другого пути задайте переменную окружения `WITCHER3_DIR` с путём к корню игры перед запуском сервера. Если подходящего ролика или русской дорожки нет, журнал открывается как обычно.

Браузер воспроизводит первые 6,9 секунды локального ролика из Белого Сада. Если автозапуск звука заблокирован, нажмите кнопку открытия журнала. При каждой перезагрузке страницы (F5) заставка проигрывается заново.

Сервер читает только индекс и начало двух записей в `content/content0/bundles/movies.bundle`. В ответе идут две длины uint32 LE, строка UTF-8, монофоническая речь ADX и видеопоток MPEG-1. Длины задают размер текста и речи в байтах. Содержимое игры остаётся на компьютере. Мод, запуск игры и внешние проигрыватели не требуются.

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
