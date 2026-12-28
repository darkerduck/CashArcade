(() => {
    'use strict';

    // Dark only by design: the light styles are kept, but there is no switch, so a saved light preference must not apply.
    document.documentElement.dataset.theme = 'dark';
})();
