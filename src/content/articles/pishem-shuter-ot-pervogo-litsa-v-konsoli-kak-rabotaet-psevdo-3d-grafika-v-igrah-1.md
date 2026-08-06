---
title: "Пишем шутер от первого лица в консоли! Как работает псевдо-3d графика в играх? #1"
slug: pishem-shuter-ot-pervogo-litsa-v-konsoli-kak-rabotaet-psevdo-3d-grafika-v-igrah-1
legacyId: 49
publishedAt: 2019-01-25
updatedAt: null
legacyPublishedAt: "25-01-2019 в 23:27"
category: Программирование
categorySlug: programmirovanie
tags: []
originalUrl: /article.php?id_article=49
historicalViews: 102120
draft: false
language: ru
authorId: 1
author: Ivan Ilin
previewImage: archive-media/thumbnails/bdw4M9_zoB.png
description: Как работает псевдо-3D графика в старых играх? Пишем на C++ консольную игру шутер от первого лица, используя метод «бросания лучей» (Ray casting). Кстати, у меня есть замечательная школа математики для программистов…
---

Как работает псевдо-3D графика в старых играх? Пишем на C++ консольную игру шутер от первого лица, используя метод «бросания лучей» (Ray casting).  
  
Кстати, у меня есть замечательная школа математики для программистов – [Академия вектозавров](https://vectozavr.ru/). Первую, бесплатную, главу пройти обязательно всем! :)  
  
Сегодня я расскажу о том, как можно написать шутер от первого лица, используя псевдо-3D графику. Такая графика повсеместно использовалась в старых игрушках типа [Wolfenstein 3D](https://ru.wikipedia.org/wiki/Wolfenstein_3D "Wolfenstein 3D"), [Doom](https://ru.wikipedia.org/wiki/Doom_\(%D0%B8%D0%B3%D1%80%D0%B0,_1993\) "Doom"), [Doom II](https://ru.wikipedia.org/wiki/Doom_II:_Hell_on_Earth "Doom II") и др.  
Вдохновлением для написания данной статьи стал видеоролик [Code-It-Yourself! First Person Shooter (Quick and Simple C++)](https://www.youtube.com/watch?v=xW8skO7MFYw "Code-It-Yourself! First Person Shooter (Quick and Simple C++)") с YouTube канала [OneLoneCoder](https://www.youtube.com/channel/UC-yuWVUplUJZvieEligKBkA "javidx9"). Мне настолько понравилась идея и простота её реализации, что я просто не мог сдержаться, чтобы не рассказать о ней!  
[На моём YouTube канале](https://www.youtube.com/channel/UCq95P8i1jJLLegYcm0Y2YTw?view_as=subscriber "ilinblog") есть видео с наглядными объяснениями этой темы:  
  


<div class="legacy-embed"><iframe title="Встроенное видео из оригинальной статьи" loading="lazy" width="560" height="315" src="https://www.youtube.com/embed/Q9zkiOClyEo" frameborder="0" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>

  
  
Как выглядела Wolfenstein 3D:  

  

  
[  
![](/archive-media/articles/gifs/pseudo3d1/Wolfenstein3D.gif)  
](/archive-media/articles/gifs/pseudo3d1/Wolfenstein3D.gif)  

  

  
  
А вот, что мы получим в итоге:  

  

  
[  
![](/archive-media/articles/gifs/pseudo3d1/result1.gif)  
](/archive-media/articles/gifs/pseudo3d1/result1.gif)  

  

  
Можно ожидать, что для написания чего то подобного понадобятся тысячи строчек кода и недели работы, **но эта программа содержит всего 180 строчек кода!**  
Я не буду много останавливаться на коде и углубляться в детали программирования, а только попытаюсь объяснить основную идею и показать результаты. [На GitHub'e автора кода](https://github.com/OneLoneCoder/CommandLineFPS "OneLoneCoder/CommandLineFPS") есть все исходники.  

## Вывод в консоль

  
Начнём с того, что просто создадим необходимые переменные:  

  


<pre class='brush: js'>
int nScreenWidth = 120; // Ширина консольного окна
int nScreenHeight = 40; // Высота консольного окна

float fPlayerX = 1.0f; // Координата игрока по оси X
float fPlayerY = 1.0f; // Координата игрока по оси Y
float fPlayerA = 0.0f; // Направление игрока

int nMapHeight = 16; // Высота игрового поля
int nMapWidth = 16;	 // Ширина игрового поля

float fFOV = 3.14159 / 3; // Угол обзора (поле видимости)
float fDepth = 30.0f;	  // Максимальная дистанция обзора
</pre>

  

  
Для вывода текста на экран мы не будем использовать стандартную функцию cout, ведь она слишком медленная. Вместо этого будет использоваться следующая конструкция:  

  


<pre class='brush: js'>
wchar_t *screen = new wchar_t[nScreenWidth*nScreenHeight + 1]; // Массив для записи в буфер
HANDLE hConsole = CreateConsoleScreenBuffer(GENERIC_READ | GENERIC_WRITE, 0, NULL, CONSOLE_TEXTMODE_BUFFER, NULL); // Буфер экрана
SetConsoleActiveScreenBuffer(hConsole); // Настройка консоли
DWORD dwBytesWritten = 0; // Для дебага

screen[nScreenWidth * nScreenHeight] = '\0';  // Последний символ - окончание строки
WriteConsoleOutputCharacter(hConsole, screen, nScreenWidth * nScreenHeight, { 0, 0 }, &dwBytesWritten); // Запись в буфер
</pre>

  

Это просто метод вывода, поэтому на нем сильно не останавливаемся.  
Теперь все готово к написанию кода. Игровую карту мы будем хранить в виде двумерного массива. Решётка будет означать стену, а точка - пустое пространство:  

  


<pre class='brush: js'>
wstring map; // Строковый массив
map += L"################";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"#..............#";
map += L"################";
</pre>

  

Вдумчивый читатель может заметить, что это же никакое не 3D, и будет абсолютно прав. Третьего измерения не будет, но мы создадим его иллюзию.  
  
Вернёмся к написанию алгоритма. Игровой цикл и вся заготовка будет выглядеть так:  

  


<pre class='brush: js'>
using namespace std;
#include &lt;iostream&gt;
#include &lt;Windows.h&gt;

int nScreenWidth = 120; // Ширина консольного окна
int nScreenHeight = 40; // Высота консольного окна

float fPlayerX = 1.0f; // Координата игрока по оси X
float fPlayerY = 1.0f; // Координата игрока по оси Y
float fPlayerA = 0.0f; // Направление игрока

int nMapHeight = 16; // Высота игрового поля
int nMapWidth = 16;	 // Ширина игрового поля

float fFOV = 3.14159 / 3; // Угол обзора (поле видимости)
float fDepth = 30.0f;	  // Максимальная дистанция обзора

int main()
{
	wchar_t *screen = new wchar_t[nScreenWidth*nScreenHeight + 1]; // Массив для записи в буфер
	HANDLE hConsole = CreateConsoleScreenBuffer(GENERIC_READ | GENERIC_WRITE, 0, NULL, CONSOLE_TEXTMODE_BUFFER, NULL); // Буфер экрана
	SetConsoleActiveScreenBuffer(hConsole); // Настройка консоли
	DWORD dwBytesWritten = 0; // Для дебага

	wstring map; // Строковый массив
	map += L"################";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"#..............#";
	map += L"################";

	while (1) // Игровой цикл
	{
		// Повторяющиеся действия
	}
	return 0;
}
</pre>

  

  
Мы будем строить изображение в два цикла, изменяя во внешнем цикле координату по $X$, а во внутреннем - по $Y$.  
Напомню, что в консоли, как и полагается, вывод текста происходит слева направо с переносом вниз. Так что координатная сетка будет выглядеть следующим образом:  

  

  
[  
![](/archive-media/remote/articles/066c52618763d587077a.jpg)  
](/archive-media/remote/articles/066c52618763d587077a.jpg)  

  

  

## Управление

  
У нас будут две степени свободы: движение вперёд-назад и поворот.  
Реализовать изменение этих параметров не составляет никакого труда:  

  


<pre class='brush: js'>
auto tp1 = chrono::system_clock::now(); // Переменные для подсчета
auto tp2 = chrono::system_clock::now(); // пройденного времени

while (1) // Игровой цикл
{
	tp2 = chrono::system_clock::now();
	chrono::duration &lt;float&gt; elapsedTime = tp2 - tp1;
	tp1 = tp2;
	float fElapsedTime = elapsedTime.count();

	if (GetAsyncKeyState((unsigned short)'A') & 0x8000)
		fPlayerA -= (1.5f) * fElapsedTime; // Клавишей "A" поворачиваем по часовой стрелке

	if (GetAsyncKeyState((unsigned short)'D') & 0x8000)
		fPlayerA += (1.5f) * fElapsedTime; // Клавишей "D" поворачиваем против часовой стрелки

	if (GetAsyncKeyState((unsigned short)'W') & 0x8000) // Клавишей "W" идём вперёд
	{
		fPlayerX += sinf(fPlayerA) * 5.0f * fElapsedTime;
		fPlayerY += cosf(fPlayerA) * 5.0f * fElapsedTime;

		if (map[(int)fPlayerY*nMapWidth + (int)fPlayerX] == '#') { // Если столкнулись со стеной, но откатываем шаг
			fPlayerX -= sinf(fPlayerA) * 5.0f * fElapsedTime;
			fPlayerY -= cosf(fPlayerA) * 5.0f * fElapsedTime;
		}
	}

	if (GetAsyncKeyState((unsigned short)'S') & 0x8000) // Клавишей "S" идём назад
	{
		fPlayerX -= sinf(fPlayerA) * 5.0f * fElapsedTime;
		fPlayerY -= cosf(fPlayerA) * 5.0f * fElapsedTime;
		if (map[(int)fPlayerY*nMapWidth + (int)fPlayerX] == '#') { // Если столкнулись со стеной, но откатываем шаг
			fPlayerX += sinf(fPlayerA) * 5.0f * fElapsedTime;
				fPlayerY += cosf(fPlayerA) * 5.0f * fElapsedTime;
		}
	}

	// Повторяющиеся действия
}
</pre>

  

  

## Ray casting

  
Мы будем строить изображение в два цикла, изменяя во внешнем цикле координату по $X$, а во внутреннем - по $Y$.  
Для того, чтобы построить часть изображения - вертикальную полоску на экране, нужно найти расстояние от наблюдателя до предмета, который попадет в эту полоску.  
У наблюдателя есть некоторый угол обзора $\theta$, в который могут попасть предметы. Расстояние до них мы и будем пытаться найти:  

  

  
[  
![](/archive-media/remote/articles/5ce3d74db851c2d67b3e.jpg)  
](/archive-media/remote/articles/5ce3d74db851c2d67b3e.jpg)  

  

Расстояние до стены будем искать итерационно: в начале мы имеем направление в котором хотим проверить наличие препятствия, после этого мы циклично, небольшими шагами идем в этом направлении. В конце концов возможно два результата: либо луч столкнулся с препятствием, либо он отправился в бесконечное путешествие.  

  

  
[  
![](/archive-media/remote/articles/1b095222b74827389b9c.jpg)  
](/archive-media/remote/articles/1b095222b74827389b9c.jpg)  

  

  
Чтобы не попадать в бесконечный цикл нужно ограничить радиус видимости. Если стенка не попала в радиус видимости, то мы будем воспринимать это как отсутствие препятствия в данном направлении.  
  
Чем дальше находится стенка, тем меньше места она должна занимать на экране и тем больше места будут занимать небо и земля.  
Такой метод определения расстояния до предмета в заданном направлении называется [методом «бросания лучей» (Ray casting)](https://ru.wikipedia.org/wiki/Ray_casting "Ray casting").  
В статье на Википедии есть иллюстрация применения такого метода:  

  

  
[  
![](/archive-media/remote/articles/30f60dd345c19470f853.gif)  
](/archive-media/remote/articles/30f60dd345c19470f853.gif)  

  

Для построения изображения наблюдатель пускает лучи с некоторым шагом, проходя по всему углу обзора. Направление луча для построения конкретной полоски на экране находится исходя из того, что за весь проход по оси $X$ экрана нужно полностью пройти угол обзора $\theta$. Угол обзора - это то, что помещается в ширину экрана:  

  


<pre class='brush: js'>
for (int x = 0; x &lt; nScreenWidth; x++) // Проходим по всем X
{
	float fRayAngle = (fPlayerA - fFOV/2.0f) + ((float)x / (float)nScreenWidth) * fFOV; // Направление луча
	// Находим расстояние до стенки в направлении fRayAngle

	float fDistanceToWall = 0.0f; // Расстояние до препятствия в направлении fRayAngle
	bool bHitWall = false; // Достигнул ли луч стенку

	float fEyeX = sinf(fRayAngle); // Координаты единичного вектора fRayAngle
	float fEyeY = cosf(fRayAngle);

	while (!bHitWall && fDistanceToWall &lt; fDepth) // Пока не столкнулись со стеной
	{											// Или не вышли за радиус видимости
		fDistanceToWall += 0.1f;

		int nTestX = (int)(fPlayerX + fEyeX*fDistanceToWall); // Точка на игровом поле
		int nTestY = (int)(fPlayerY + fEyeY*fDistanceToWall); // в которую попал луч

		if (nTestX &lt; 0 || nTestX &gt;= nMapWidth || nTestY &lt; 0 || nTestY &gt;= nMapHeight)
		{ // Если мы вышли за зону
			bHitWall = true;
			fDistanceToWall = fDepth;
		}
		else if (map[nTestY*nMapWidth + nTestX] == '#')
			bHitWall = true;

	for (int y = 0; y &lt; nScreenHeight; y++) // При заданном X проходим по всем Y
	{
		// В этом цикле рисуется вертикальная полоска
	}
}
</pre>

  

  
По сути, у нас теперь есть все для того, чтобы создать иллюзию 3D. Имея расстояние $d$ до стенки в данном направлении, мы можем вычислить её высоту относительно экрана. Как это сделать? Нужно понять как изменяется относительная высота объектов при изменении расстояния до них:  

  

  
[  
![](/archive-media/remote/articles/cf8da0c3eab189606169.jpg)  
](/archive-media/remote/articles/cf8da0c3eab189606169.jpg)  

  

  
Из подобия треугольников сразу получаем зависимость относительной высоты кота от расстояния до него. Мы строим проекцию в точку (глаз), при которой мы получаем [перспективу](https://ru.wikipedia.org/wiki/%D0%9F%D0%B5%D1%80%D1%81%D0%BF%D0%B5%D0%BA%D1%82%D0%B8%D0%B2%D0%B0 "Перспектива"):  

  

  
[  
![](/archive-media/remote/articles/e89528a093a2aed45245.jpg)  
](/archive-media/remote/articles/e89528a093a2aed45245.jpg)  

  

  
Видно, что если расстояние $d$ равно $d'$, высота кота относительно экрана равна его "настоящей" высоте. То есть расстояние $d'$, на котором находится экран от наблюдателя - это расстояние на котором размеры объектов не искажаются.  
Для отрисовки полоски нужно задать две координаты по Y: первая - это координата, где начинается стенка и заканчивается небо (идем сверху вниз и сначала прорисовываем небо), а вторая указывает, где заканчивается стенка и начинается пол.  
Сделаем эти две точки симметричными относительно центра по высоте, задав их следующими формулами:  


$$
y_1 = \frac{h'}{2}\left(1-\frac{1}{d}\right) \qquad (1)
$$

  


$$
y_2 = \frac{h'}{2}\left(1+\frac{1}{d}\right) \qquad (2)
$$

  
Видно, что если расстояние $d$ до стенки становится большим, то эти точки сходятся в центр и высота полоски становится маленькой. То есть небо и пол занимают почти все место.  
Если расстояние становится маленьким, то эти точки уходят вниз и полоска увеличивается. Легко убедиться, что формулы (1) и (2) задают размер стенки, как и положено, обратно пропорциональным расстоянию до неё. Действительно:  


$$
b'=h' - 2\frac{h'}{2}(1-\frac{1}{d}) = \frac{h'}{d}
$$

  
То есть размер стенки в данном случае равен размеру экрана, а экран расположен на расстоянии 1 метр от наблюдателя.  

  

  
[  
![](/archive-media/remote/articles/ec7d876e54edca536f70.jpg)  
](/archive-media/remote/articles/ec7d876e54edca536f70.jpg)  

  

  
**Резюмируя происходящее:** для отрисовки изображения мы пускаем лучи от наблюдателя в пределах угла обзора. В направлении каждого такого луча, идя маленькими шагами, считаем расстояние до ближайшего препятствия. Теперь на экране мы рисуем много вертикальных полосок разной высоты. Высоту этой полоски задаём таким образом, чтобы она была пропорциональна расстоянию до стенки в соответствующем направлении. На выходе получаем эффект третьего измерения:  

  

  
[  
![](/archive-media/remote/articles/3b4a01ae3a584aa957a4.jpg)  
](/archive-media/remote/articles/3b4a01ae3a584aa957a4.jpg)  

  

Теперь подробно разберём, как реализовать это:  

  


<pre class='brush: js'>
for (int x = 0; x &lt; nScreenWidth; x++)  // Проходим по всем X
{
	float fRayAngle = (fPlayerA - fFOV/2.0f) + ((float)x / (float)nScreenWidth) * fFOV; // Направление луча

	float fDistanceToWall = 0.0f; // Расстояние до препятствия в направлении fRayAngle
	bool bHitWall = false; // Достигнул ли луч стенку

	float fEyeX = sinf(fRayAngle); // Координаты единичного вектора fRayAngle
	float fEyeY = cosf(fRayAngle);

	while (!bHitWall && fDistanceToWall &lt; fDepth) // Пока не столкнулись со стеной
	{											       // Или не вышли за радиус видимости
		fDistanceToWall += 0.1f;

		int nTestX = (int)(fPlayerX + fEyeX*fDistanceToWall); // Точка на игровом поле
		int nTestY = (int)(fPlayerY + fEyeY*fDistanceToWall); // в которую попал луч

		if (nTestX &lt; 0 || nTestX &gt;= nMapWidth || nTestY &lt; 0 || nTestY &gt;= nMapHeight)
		{ // Если мы вышли за карту, то дальше смотреть нет смысла - фиксируем соударение на расстоянии видимости
			bHitWall = true;
			fDistanceToWall = fDepth;
		}
		else if (map[nTestY*nMapWidth + nTestX] == '#')
		{ // Если встретили стену, то заканчиваем цикл
			bHitWall = true;
		}
	}

	//Вычисляем координаты начала и конца стенки по формулам (1) и (2)
	int nCeiling = (float)(nScreenHeight/2.0) - nScreenHeight / ((float)fDistanceToWall);
	int nFloor = nScreenHeight - nCeiling;

	short nShade;

	if (fDistanceToWall &lt;= fDepth / 3.0f)		nShade = 0x2588; // Если стенка близко, то рисуем
	else if (fDistanceToWall &lt; fDepth / 2.0f)	nShade = 0x2593; // светлую полоску
	else if (fDistanceToWall &lt; fDepth / 1.5f)	nShade = 0x2592; // Для отдалённых участков
	else if (fDistanceToWall &lt; fDepth)			nShade = 0x2591; // рисуем более темную
	else										 nShade = ' ';

	for (int y = 0; y &lt; nScreenHeight; y++)
	{
		if (y &lt;= nCeiling)
			screen[y*nScreenWidth + x] = ' ';
		else if(y &gt; nCeiling && y &lt;= nFloor)
			screen[y*nScreenWidth + x] = nShade;
		else
		{
			// То же самое с полом - более близкие части рисуем более заметными символами
			float b = 1.0f - ((float)y - nScreenHeight / 2.0) / ((float)nScreenHeight / 2.0);
			if (b &lt; 0.25)		nShade = '#';
			else if (b &lt; 0.5)	nShade = 'x';
			else if (b &lt; 0.75)	nShade = '~';
			else if (b &lt; 0.9)	nShade = '-';
			else				 nShade = ' ';

			screen[y*nScreenWidth + x] = nShade;
		}
	}
}
</pre>

  

  
На выходе получается достаточно красиво:  

  

  
[  
![](/archive-media/articles/gifs/pseudo3d1/result2.gif)  
](/archive-media/articles/gifs/pseudo3d1/result2.gif)  

  

  

## Отображение рёбер

  
Выглядит наша программа уже неплохо, но ориентироваться по карте всё равно тяжело. Хорошо бы добавить отображение рёбер стен.  
Но как мы поймем, что смотрим именно на ребро? Если мы определили, что произошло столкновение со стеной, то мы сразу же можем (точно) определить её местоположение, а значит и местоположение её четырёх рёбер.  
То есть у нас есть четыре вектора, которые направлены от наблюдателя точно в рёбра стенки. Если угол между испускаемым лучом и одним из этих векторов становится маленьким, то мы будем воспринимать эту часть стенки за ребро и рисовать её другим символом:  

  

  
[  
![](/archive-media/remote/articles/cd5274919812314f989f.jpg)  
](/archive-media/remote/articles/cd5274919812314f989f.jpg)  

  

  
Минимальный угол между двумя единичными векторами достигается при их максимальном скалярном произведении. Мы будем искать скалярное произведение между единичным вектором направления и единичными векторами, ведущими в рёбра стенки:  

  


<pre class='brush: js'>
vector &lt;pair &lt;float, float&gt;&gt; p;

for (int tx = 0; tx &lt; 2; tx++)
	for (int ty = 0; ty &lt; 2; ty++) // Проходим по всем 4м рёбрам
	{
		float vx = (float)nTestX + tx - fPlayerX; // Координаты вектора,
		float vy = (float)nTestY + ty - fPlayerY; // ведущего из наблюдателя в ребро
		float d = sqrt(vx*vx + vy*vy); // Модуль этого вектора
		float dot = (fEyeX*vx / d) + (fEyeY*vy / d); // Скалярное произведение (единичных векторов)
		p.push_back(make_pair(d, dot)); // Сохраняем результат в массив
	}
// Мы будем выводить два ближайших ребра, поэтому сортируем их по модулю вектора ребра
sort(p.begin(), p.end(), [](const pair &lt;float, float&gt; &left, const pair &lt;float, float&gt; &right) {return left.first &lt; right.first; });

float fBound = 0.005; // Угол, при котором начинаем различать ребро.
if (acos(p.at(0).second) &lt; fBound) bBoundary = true;
if (acos(p.at(1).second) &lt; fBound) bBoundary = true;
</pre>

  

  
Если флаг bBoundary принимает значение true, то мы печатаем вертикальную черту вместо стенки.  
Теперь мы можем видеть границы стен:  

  

  
[  
![](/archive-media/articles/gifs/pseudo3d1/result3.gif)  
](/archive-media/articles/gifs/pseudo3d1/result3.gif)  

  

  
Получилась вполне себе сносная бродилка времен 90x.  
Исходники, как я уже говорил выше, вы можете найти [на GitHub'e автора кода.](https://github.com/OneLoneCoder/CommandLineFPS "OneLoneCoder/CommandLineFPS")  
Если данная статья вам понравилась, то поделитесь ею с друзьями или оставьте комментарий - мне будет очень приятно С:  
Скорее всего я напишу вторую часть, в которой расскажу о том, как можно сильно улучшить данный результат и сделать настоящий шутер!
