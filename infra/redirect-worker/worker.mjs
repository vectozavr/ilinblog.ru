const ARCHIVE_ORIGIN = 'https://ilinblog.ru';
const ARCHIVE_ROOT_URL = `${ARCHIVE_ORIGIN}/`;

const ARTICLE_PATHS_BY_ID = Object.freeze({
  9: '/articles/rossiya/',
  10: '/articles/sneg-sneg/',
  24: '/articles/informatsiya-o-ilinblog-kak-stat-avtorom/',
  29: '/articles/pochemu-na-vraschayuschemsya-spinere-my-vidim-tsvety/',
  32: '/articles/kak-podbrosit-butylku-tak-chtoby-ona-prizemlilas-na-dno-water-bottle-flipp-challenge/',
  38: '/articles/fraktaly-dla-klastery-i-sluchainye-bluzhdaniya/',
  40: '/articles/neironnye-seti-machine-learning-1/',
  44: '/articles/petlevoi-mayatnik-chislennoe-modelirovanie-tyuf-looping-pendulum/',
  46: '/articles/opisanie-dvizheniya-zhestkogo-shara-kompyuternaya-simulyatsiya-1/',
  47: '/articles/kak-delayutsya-krasivye-tsvetnye-grafiki-i-diagrammy/',
  49: '/articles/pishem-shuter-ot-pervogo-litsa-v-konsoli-kak-rabotaet-psevdo-3d-grafika-v-igrah-1/',
  50: '/articles/kak-rabotaet-kalkulyator-sozdaem-svoyu-vychislitelnuyu-mashinu-1/',
  53: '/articles/kak-rabotayut-lazery-vozmozhno-li-sdelat-lazer-toni-starka/',
  54: '/articles/iypt-ili-turnir-yunyh-fizikov-2020-novye-zadachi-dlya-yunyh-issledovatelei/',
  58: '/articles/saxon-bowl-iypt-2020-analytical-solution-from-ilinblog-saksonskaya-miska/',
  59: '/articles/kak-rabotaet-kalkulyator-sozdaem-svoyu-vychislitelnuyu-mashinu-2/',
  60: '/articles/zakon-elektromagnitnoi-induktsii-zakon-faradeya/',
  63: '/articles/kak-ya-napisal-onlain-shuter-na-c-za-nedelyu/',
});

function permanentRedirect(location) {
  return new Response(null, {
    status: 301,
    headers: {
      'Cache-Control': 'public, max-age=86400',
      Location: location,
    },
  });
}

function normalizeArticleId(value) {
  return value?.replace(/^0+(?=\d)/, '') ?? null;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const normalizedPath = url.pathname.toLowerCase().replace(/\/+$/, '');

    if (normalizedPath === '/article.php') {
      const articleId = normalizeArticleId(
        url.searchParams.get('article_id') ?? url.searchParams.get('id_article'),
      );
      const articlePath = articleId ? ARTICLE_PATHS_BY_ID[articleId] : undefined;

      return permanentRedirect(articlePath ? `${ARCHIVE_ORIGIN}${articlePath}` : ARCHIVE_ROOT_URL);
    }

    if (url.hostname === 'www.ilinblog.ru') {
      return permanentRedirect(`${ARCHIVE_ORIGIN}${url.pathname}${url.search}`);
    }

    if (url.hostname === 'ilinblog.ru') {
      return fetch(request);
    }

    return new Response('This Worker only serves ilinblog.ru.', { status: 404 });
  },
};
