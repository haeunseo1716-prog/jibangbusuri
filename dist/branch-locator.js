(() => {
  const locator = document.querySelector('#branch-locator');
  const region = locator.querySelector('#branch-region');
  const search = locator.querySelector('#branch-search');
  const list = locator.querySelector('.branch-list');
  const empty = locator.querySelector('.branch-empty');
  const status = locator.querySelector('.branch-map-status');
  const branches = Array.from(list.querySelectorAll('.branch-card'), (card) => ({
    card,
    title: card.querySelector('h2').textContent,
    position: [Number(card.dataset.lat), Number(card.dataset.lon)],
    marker: null,
  }));
  const normalize = (value) => value.normalize('NFC').toLowerCase().replace(/\s+/g, '');
  let map;
  let pins;
  let selectedBranch;
  let updateMap;
  const pinMarkup = '<svg aria-hidden="true" viewBox="0 0 25 30"><path fill="currentColor" fill-rule="evenodd" d="M12.5 0A12.5 12.5 0 0 0 0 12.5C0 20 7.5 26.5 12.5 30 17.5 26.5 25 20 25 12.5A12.5 12.5 0 0 0 12.5 0Zm0 6.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z"/></svg>';

  function selectBranch(branch) {
    selectedBranch = branch;
    for (const item of branches) item.setSelected?.(item === branch);
  }

  function activateBranch(branch) {
    selectBranch(branch);
    list.scrollTop += branch.card.getBoundingClientRect().top - list.getBoundingClientRect().top;
    branch.card.querySelector('.branch-link').focus({ preventScroll: true });
  }

  function showMatches() {
    if (!updateMap) return;
    const visible = branches.filter(({ card }) => !card.hidden);
    updateMap(visible);
    selectBranch(visible.length === 1 ? visible[0] : visible.includes(selectedBranch) ? selectedBranch : undefined);
  }

  function filterBranches() {
    const query = normalize(search.value);
    for (const { card, title } of branches) {
      card.hidden = Boolean((region.value && card.dataset.region !== region.value) || !normalize(title).includes(query));
    }
    empty.hidden = branches.some(({ card }) => !card.hidden);
    list.scrollTop = 0;
    showMatches();
  }

  region.addEventListener('change', filterBranches);
  search.addEventListener('input', filterBranches);

  function addBaseMap() {
    const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

    function addRasterFallback() {
      const raster = L.tileLayer('https://basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png', {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution,
      });
      raster.on('tileload', () => { status.hidden = true; });
      raster.on('tileerror', () => {
        if (!status.hidden) status.textContent = '지도 연결을 확인하거나 지점 자세히 보기에서 네이버 지도를 열 수 있습니다.';
      });
      raster.addTo(map);
    }

    if (!L.maplibreGL || !document.createElement('canvas').getContext('webgl2')) {
      addRasterFallback();
      return;
    }

    const vector = L.maplibreGL({
      style: 'assets/maplibre/branch-dark-style.json',
      interactive: false,
      attributionControl: false,
      minZoom: -1,
    });
    try {
      vector.addTo(map);
    } catch {
      if (map.hasLayer(vector)) map.removeLayer(vector);
      addRasterFallback();
      return;
    }
    map.attributionControl.addAttribution(attribution);
    const renderer = vector.getMaplibreMap();
    let loaded = false;
    renderer.once('load', () => {
      loaded = true;
      status.hidden = true;
    });
    renderer.on('error', ({ sourceId }) => {
      if (loaded || (!sourceId && renderer.isStyleLoaded())) return;
      map.attributionControl.removeAttribution(attribution);
      map.removeLayer(vector);
      addRasterFallback();
    });
  }

  function startLeaflet() {
    status.hidden = false;
    if (!window.L) {
      status.textContent = '지도를 불러올 수 없습니다. 지점 자세히 보기에서 네이버 지도를 열 수 있습니다.';
      return;
    }
    map = L.map('branch-map-canvas', {
      scrollWheelZoom: true,
      maxZoom: 19,
      zoomAnimation: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    pins = L.featureGroup().addTo(map);
    const icon = L.divIcon({
      className: 'branch-map-pin',
      html: pinMarkup,
      iconSize: [25, 30],
      iconAnchor: [12.5, 30],
      tooltipAnchor: [0, -27],
    });
    for (const branch of branches) {
      const { title, position } = branch;
      branch.marker = L.marker(position, { icon, title, autoPanOnFocus: false });
      branch.marker.on('add', () => branch.marker.getElement().setAttribute('aria-label', title));
      branch.marker.bindTooltip(title, { direction: 'top' });
      branch.marker.on('click', () => activateBranch(branch));
      branch.setSelected = (selected) => {
        const pin = branch.marker.getElement();
        if (!pin) return;
        pin.classList.toggle('is-selected', selected);
        if (selected) pin.setAttribute('aria-current', 'true');
        else pin.removeAttribute('aria-current');
      };
    }
    new ResizeObserver(() => map.invalidateSize({ pan: false })).observe(map.getContainer());
    updateMap = (visible) => {
      pins.clearLayers();
      for (const { marker } of visible) pins.addLayer(marker);
      if (visible.length === 1) map.setView(visible[0].position, 15, { animate: false });
      if (visible.length > 1) map.fitBounds(pins.getBounds(), { padding: [42, 42], maxZoom: 15, animate: false });
    };
    showMatches();
    if (!branches.some(({ card }) => !card.hidden)) {
      map.fitBounds(branches.map(({ position }) => position), { padding: [42, 42], maxZoom: 15, animate: false });
    }
    addBaseMap();
  }

  function startKakao(appKey) {
    status.textContent = '카카오 지도를 불러오는 중입니다.';
    status.hidden = false;

    const mapCanvas = document.querySelector('#branch-map-canvas');
    const container = document.createElement('div');
    container.className = 'branch-kakao-canvas';
    container.inert = true;
    mapCanvas.after(container);

    const sdk = document.createElement('script');
    const url = new URL('https://dapi.kakao.com/v2/maps/sdk.js');
    url.searchParams.set('appkey', appKey);
    url.searchParams.set('autoload', 'false');
    sdk.src = url.href;

    let cancelled = false;
    let resize;
    let cleanUpMap;

    function showKakaoError() {
      cancelled = true;
      clearTimeout(timeout);
      resize?.disconnect();
      cleanUpMap?.();
      container.remove();
      sdk.remove();
      status.textContent = '카카오 지도를 불러올 수 없습니다. 지점 자세히 보기에서 네이버 지도를 열 수 있습니다.';
    }

    const timeout = setTimeout(showKakaoError, 15000);
    sdk.onerror = showKakaoError;
    sdk.onload = () => {
      if (cancelled) return;
      const maps = window.kakao?.maps;
      if (!maps?.load) {
        showKakaoError();
        return;
      }

      maps.load(() => {
        if (cancelled) return;
        try {
          const point = ({ position }) => new maps.LatLng(...position);
          const kakaoMap = new maps.Map(container, { center: point(branches[0]), level: 11, scrollwheel: true });
          kakaoMap.addControl(new maps.ZoomControl(), maps.ControlPosition.RIGHT);
          const overlays = new Map();
          const showDetail = (branch) => {
            kakaoMap.setCenter(point(branch));
            kakaoMap.setLevel(2);
          };
          for (const branch of branches) {
            const pin = document.createElement('button');
            pin.type = 'button';
            pin.className = 'branch-map-pin branch-map-pin-button';
            pin.title = branch.title;
            pin.setAttribute('aria-label', branch.title);
            pin.innerHTML = pinMarkup;
            pin.addEventListener('click', () => {
              activateBranch(branch);
              showDetail(branch);
            });
            const overlay = new maps.CustomOverlay({
              position: point(branch), content: pin, yAnchor: 1, clickable: true,
            });
            overlays.set(branch, { overlay, pin });
          }

          function fitOverview(visible) {
            const bounds = new maps.LatLngBounds();
            for (const branch of visible) bounds.extend(point(branch));
            kakaoMap.setBounds(bounds, 42, 42, 42, 42);
          }

          function updateKakao(visible) {
            for (const [branch, { overlay }] of overlays) overlay.setMap(visible.includes(branch) ? kakaoMap : null);
            if (visible.length === 1) showDetail(visible[0]);
            else if (visible.length > 1) fitOverview(visible);
          }

          function showKakao() {
            if (cancelled) return;
            maps.event.removeListener(kakaoMap, 'tilesloaded', showKakao);
            clearTimeout(timeout);
            for (const [branch, { pin }] of overlays) {
              branch.setSelected = (selected) => {
                pin.classList.toggle('is-selected', selected);
                if (selected) pin.setAttribute('aria-current', 'true');
                else pin.removeAttribute('aria-current');
              };
            }
            updateMap = updateKakao;
            container.classList.add('is-ready');
            container.inert = false;
            status.hidden = true;
            showMatches();
          }
          cleanUpMap = () => maps.event.removeListener(kakaoMap, 'tilesloaded', showKakao);
          maps.event.addListener(kakaoMap, 'tilesloaded', showKakao);
          fitOverview(branches);
          resize = new ResizeObserver(() => kakaoMap.relayout());
          resize.observe(container);
        } catch {
          showKakaoError();
        }
      });
    };
    document.head.append(sdk);
  }

  function startMap() {
    const key = document.querySelector('meta[name="kakao-maps-app-key"]')?.content.trim();
    if (key) startKakao(key);
    else startLeaflet();
  }

  filterBranches();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      startMap();
    }, { rootMargin: '200px' });
    observer.observe(locator);
  } else {
    startMap();
  }
})();
