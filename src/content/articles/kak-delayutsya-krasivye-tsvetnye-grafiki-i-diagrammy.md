---
title: Как делаются красивые цветные графики и диаграммы?
slug: kak-delayutsya-krasivye-tsvetnye-grafiki-i-diagrammy
legacyId: 47
publishedAt: 2019-01-13
updatedAt: null
legacyPublishedAt: "13-01-2019 в 13:43"
category: Программирование
categorySlug: programmirovanie
tags: []
originalUrl: /article.php?id_article=47
historicalViews: 4505
draft: false
language: ru
authorId: 1
author: Ivan Ilin
previewImage: archive-media/thumbnails/1CdV_XyUc3.png
description: Сегодня я расскажу о том, как можно сделать цветные диаграммы или графики. По сути, это просто трехмерные графики в двумерном виде. Кстати, у меня есть замечательная школа математики для программистов – Академия…
---

Сегодня я расскажу о том, как можно сделать цветные диаграммы или графики. По сути, это просто трехмерные графики в двумерном виде.  
  
Кстати, у меня есть замечательная школа математики для программистов – [Академия вектозавров](https://vectozavr.ru/). Первую, бесплатную, главу пройти обязательно всем! :)  
  
Недавно я моделировал электрическое поле от заряда и мне хотелось наглядно и красиво показать цветом величину потенциала в точке. С этой задачей я уже давно сталкивался, но решал её не очень красиво. Моя реализация была плоха тем, что использовался только один цвет. То есть была функция, которая принимает число от нуля до единицы и возвращает оттенок серого. Чем ближе параметр к единице, тем более черный цвет она отдает на выход. При таком подходе не всегда удаётся четко показать границы важных областей. В некоторых языках ещё есть функция интерполяции одного цвета в другой, что по сути есть то же самое.  

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8dd8d/BKY5eSJhlzc.jpg)  
](https://pp.userapi.com/c851436/v851436376/8dd8d/BKY5eSJhlzc.jpg)  

  

А мне хотелось добиться примерно такого результата:  

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8ddea/nx1pYfuo80g.jpg)  
](https://pp.userapi.com/c851436/v851436376/8ddea/nx1pYfuo80g.jpg)  

  

Видно, что здесь используются все цвета радуги и выглядит это очень красиво. В общем, решил я сам написать функцию, которая возвращала бы цвет в зависимости от параметра на входе.  

## Способ представления цвета. Система RGB и HEX

  
Начнём с того, как мы будем представлять цвет. Самыми популярными форматами хранения цветов является RGB (Red, Green, Blue) и HTML таблица цветов. Нам будет удобнее работать с форматом RGB. RGB – это аддитивная модель хранения цвета с помощью трех основных цветов. Выбор основных цветов, вообще то говоря, произвольный. Красный, зелёный и желтый выбраны из-за наших особенностей восприятия цвета. На каждый цвет приходится по одному байту (число от $0$ до $255$). С помощью $3$х байт таким способом удастся закодировать $256*256*256 = 16777216$ цветов! Такого количества оттенков хватает с головой для любых целей.  

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8dd84/_iZclWzvEhM.jpg)  
](https://pp.userapi.com/c851436/v851436376/8dd84/_iZclWzvEhM.jpg)  

  

По сути, цвета в RGB – это трёхмерные векторы:  
  


$$
Color = [a_1, a_2, a_3]
$$

  
Где $a_1, a_2$ и $a_3$ – это оттенки красного, зелёного и синего цветов соответственно, суть числа от $0$ до $255$.  
HTML таблица цветов предлагает способ хранения в виде шестнадцатеричных чисел. Между цветами одной системы и другой есть правило перевода (Существует биективное отображение).  

## Принцип сопоставления цветов с числами

  
Нам нужен такой алгоритм, который бы принимал число от нуля до единицы (нормированный параметр), а возвращал соответствующий цвет. Для того, чтобы понять, как построить такой алгоритм нужно просто посмотреть на весь спектр цветов и понять, как меняются числа $a_1, a_2$ и $a_3$:  

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8dde3/GvQGAUzuDug.jpg)  
](https://pp.userapi.com/c851436/v851436376/8dde3/GvQGAUzuDug.jpg)  

  

  
Видно, что чтобы пройтись по всем цветам нужно поочередно непрерывно изменять компоненты $[a_1, a_2, a_3]$ вектора цвета.  
  
В зависимости от того, какой параметр дан на вход возвращаем нужный цвет:  

  


<pre class='brush: js'>
function color_interpolate(progress) {
	var result_color = [0, 0, 255]; // Вектор цвета RGB

	if((progress &lt;= 0) || (progress &gt;= 1)) // Случаи, когда параметр меньше 0 или больше 1
		return (progress &lt;= 0) ? "rgb(0,0,255)" : "rgb(255,0,0)";

	if(progress &lt; 0.25) // Синий -&gt; Голубой
		result_color = [0, (progress/0.25)*255, 255];
	else if(progress &lt; 0.5) // Голубой -&gt; Зелёный
		result_color = [0, 255, 255*(1-(progress-0.25)/0.25)];
	else if(progress &lt; 0.75) // Зелёный -&gt; Жёлтый
		result_color = [255*(progress-0.5)/0.25, 255, 0];
	else // Жёлтый -&gt; Красный
		result_color = [255, 255*(1-(progress-0.75)/0.25), 0];

	return "rgb(" + result_color[0]
				  + "," + result_color[1]
				  + "," + result_color[2] + ")"; // Возвращаем готовый цвет
}
</pre>

  

Можно уменьшить функцию color\_interpolate, если последовательно изменять цвет - начнем с синего цвета и доберёмся до нужного:  

  


<pre class='brush: js'>
function color_interpolate(progress) {
	var result_color = [0, 0, 255];

	if((progress &lt;= 0) || (progress &gt;= 1))
		return (progress &lt;= 0) ? "rgb(0,0,255)" : "rgb(255,0,0)";

	for(var i = 0; progress &gt; (i+1)/4; i++)
		result_color[(i+1)%3] = (i%2 == 0) ? 255 : 0;

	result_color[(i+1)%3] = (i%2 == 0) ? (4*progress - i)*255 : (1 + i-4*progress)*255;
	return "rgb(" + result_color[0]
				  + "," + result_color[1]
				  + "," + result_color[2] + ")";
}
</pre>

  

То же самое, но на C++:

  


<pre class='brush: js'>
std::vector&lt;int&gt; colorInterpolate(double progress) {
    std::vector&lt;int&gt; result_color = {0, 0, 255};
    if((progress &lt;= 0) || (progress &gt;= 1))
        return (progress &lt;= 0) ? result_color : std::vector&lt;int&gt;{255,0,0};
    int i = 0;
    for(i = 0; progress &gt; (double)(i+1)/4; i++)
        result_color[(i+1)%3] = (i%2 == 0) ? 255 : 0;
    result_color[(i+1)%3] = (i%2 == 0) ? (4*progress - i)*255 : (1 + i-4*progress)*255;

    return result_color;
}
</pre>

  

Теперь протестируем полученную функцию на примерах.  

## Примеры использования

  
Для начала построим графики некоторых функций.  
Функция  


$$
z = x+y
$$

  
будет выглядеть следующим образом:  

  

  
[  
![](/archive-media/remote/articles/274f7cf61f34bca83271.jpg)  
](/archive-media/remote/articles/274f7cf61f34bca83271.jpg)  

  

  
Как и следовало ожидать мы получили простой градиент.  
Попробуем что-нибудь поинтереснее:  

  

  


$$
z = cos\left(\frac{10x}{y}\right)
$$

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8de12/6ti9kvBSgKk.jpg)  
](https://pp.userapi.com/c851436/v851436376/8de12/6ti9kvBSgKk.jpg)  

  

  

  


$$
z = cos(sin(cos(xy)y))
$$

  

  
[  
![](/archive-media/remote/articles/d5f97f84135e0a48a4d0.jpg)  
](/archive-media/remote/articles/d5f97f84135e0a48a4d0.jpg)  

  

  

  


$$
z = cos(x sin(y cos(xy)))
$$

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8de20/7kBY41KcXQY.jpg)  
](https://pp.userapi.com/c851436/v851436376/8de20/7kBY41KcXQY.jpg)  

  

  

  


$$
z = sin\left(\frac{x}{y}\right) sin\left(\frac{y}{x}\right)
$$

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8de27/-3iQ7ZLrKHY.jpg)  
](https://pp.userapi.com/c851436/v851436376/8de27/-3iQ7ZLrKHY.jpg)  

  

  

  


$$
z = sin(x) + sin(y)
$$

  

  
[  
![](/archive-media/remote/articles/8449db9a86f811dc32bd.jpg)  
](/archive-media/remote/articles/8449db9a86f811dc32bd.jpg)  

  

  

  


$$
z = sin(x) cos(sin(x) y)
$$

  

  
[  
![](https://pp.userapi.com/c851436/v851436376/8de35/nMzCk5nykFQ.jpg)  
](https://pp.userapi.com/c851436/v851436376/8de35/nMzCk5nykFQ.jpg)  

  

  

  


$$
z = \frac{sin(x)}{sin(y)}
$$

  

  
[  
![](/archive-media/remote/articles/0823d3ebf5527fb907c1.jpg)  
](/archive-media/remote/articles/0823d3ebf5527fb907c1.jpg)  

  

  

  
  
Кулоновский потенциал заряда выражается следующим образом:  
  


$$
\varphi = \frac{q}{r}
$$

  
Имея распределение зарядов можно посчитать потенциал во всех точках:  

  

  
[  
![](/archive-media/remote/articles/5de1fbf63f308b9c3563.jpg)  
](/archive-media/remote/articles/5de1fbf63f308b9c3563.jpg)  

  

Черными линиями обозначены направления электрического поля (силовые линии). Если проводить замкнутые кривые, перпендикулярные силовым линиям в каждой точке, мы получим так называемые эквипотенциали (линии вдоль которых потенциал не меняется, а значит цвет остаётся постоянным)
