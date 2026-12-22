import { CATEGORIES } from '../data/bikes.js';

const CATEGORY_ACCENTS = {
  supersport: '#ef4444',
  supersport600: '#3b82f6',
  hypersport: '#f97316',
  naked: '#eab308',
  electric: '#14b8a6',
  cruiser: '#c084fc',
};

export class ShowroomUI {
  constructor(bikes, state, actions) {
    this.bikes = bikes;
    this.state = state;
    this.actions = actions;
    this.activeCategory = 'all';
    this.activeSpecTab = 'engine';
    this.pinEls = [];

    this.cacheDOM();
    this.bindEvents();
    this.renderCategories();
    this.renderCarousel();
    this.setupCompareModal();
    this.setupAboutModal();
  }

  cacheDOM() {
    this.catEl = document.getElementById('category-filters');
    this.carouselEl = document.getElementById('bike-carousel');
    this.hotspotsLayer = document.getElementById('hotspots-layer');

    this.elCat = document.getElementById('bike-category');
    this.elYear = document.getElementById('bike-year');
    this.elGlbBadge = document.getElementById('glb-badge');
    this.elTitle = document.getElementById('bike-title');
    this.elTagline = document.getElementById('bike-tagline');
    this.elQsPower = document.getElementById('qs-power');
    this.elQsTorque = document.getElementById('qs-torque');
    this.elQsWeight = document.getElementById('qs-weight');
    this.elQsAccel = document.getElementById('qs-accel');
    this.elPaintName = document.getElementById('paint-name');
    this.elSwatches = document.getElementById('paint-swatches');
    this.elQsFTire = document.getElementById('qs-ftire');
    this.elQsRTire = document.getElementById('qs-rtire');
    this.elModelCredit = document.getElementById('model-credit');

    this.specsPanel = document.getElementById('specs-panel');
    this.specsScrollCue = document.getElementById('btn-specs-scroll');
    this.elSpecsHeading = document.getElementById('specs-heading');
    this.elSpecsDesc = document.getElementById('specs-desc');
    this.elSpecsContent = document.getElementById('specs-content');

    this.hsCard = document.getElementById('hotspot-card');
    this.hsTitle = document.getElementById('hs-title');
    this.hsDetail = document.getElementById('hs-detail');

    this.elTelRpm = document.getElementById('tel-rpm');
    this.elTelRpmBar = document.getElementById('tel-rpm-bar');
    this.elTelSpeed = document.getElementById('tel-speed');
    this.elTelGear = document.getElementById('tel-gear');

    this.btnDyno = document.getElementById('btn-dyno');
    this.btnSusp = document.getElementById('btn-susp');
    this.btnLights = document.getElementById('btn-lights');
    this.btnHighBeam = document.getElementById('btn-highbeam');
    this.btnHazards = document.getElementById('btn-hazards');
    this.btnXray = document.getElementById('btn-xray');
    this.btnExplode = document.getElementById('btn-explode');
    this.btnHotspots = document.getElementById('btn-hotspots');
    this.btnAutoRotate = document.getElementById('btn-autorotate');
  }

  bindEvents() {
    this.btnDyno.addEventListener('click', () => this.actions.toggleDyno());
    this.btnSusp.addEventListener('click', () => this.actions.triggerSuspension());
    this.btnLights.addEventListener('click', () => this.actions.toggleLights());
    this.btnHighBeam.addEventListener('click', () => this.actions.toggleHighBeam());
    this.btnHazards.addEventListener('click', () => this.actions.toggleHazards());
    this.btnXray.addEventListener('click', () => this.actions.toggleXray());
    this.btnExplode.addEventListener('click', () => this.actions.toggleExplode());
    this.btnHotspots.addEventListener('click', () => this.actions.toggleHotspots());
    this.btnAutoRotate.addEventListener('click', () => this.actions.toggleAutoRotate());

    // Camera preset buttons
    document.querySelectorAll('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.activeHotspot = null;
        this.renderHotspotCard();
        this.actions.setCamera(btn.dataset.cam);
      });
    });

    // Specs panel open/close
    document.getElementById('btn-toggle-specs').addEventListener('click', () => {
      this.specsPanel.classList.add('open');
    });
    document.getElementById('btn-close-specs').addEventListener('click', () => {
      this.specsPanel.classList.remove('open');
    });
    this.specsScrollCue.addEventListener('click', () => {
      this.elSpecsContent.scrollBy({ top: this.elSpecsContent.clientHeight * 0.72, behavior: 'smooth' });
    });
    this.elSpecsContent.addEventListener('scroll', () => this.updateSpecsScrollCue(), { passive: true });
    window.addEventListener('resize', () => this.updateSpecsScrollCue());

    // Specs tabs
    document.querySelectorAll('.stab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.stab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        this.activeSpecTab = tab.dataset.tab;
        this.renderSpecs();
      });
    });

    // Close hotspot card
    document.getElementById('hotspot-close').addEventListener('click', () => {
      this.state.activeHotspot = null;
      this.renderHotspotCard();
      this.actions.setCamera('hero');
    });

    // Fullscreen
    document.getElementById('btn-fullscreen').addEventListener('click', () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
      else document.exitFullscreen?.();
    });

  }

  renderCategories() {
    this.catEl.innerHTML = '';
    CATEGORIES.forEach((c) => {
      const btn = document.createElement('button');
      btn.className = `cat-pill ${this.activeCategory === c.key ? 'active' : ''}`;
      btn.textContent = c.label;
      btn.addEventListener('click', () => {
        this.activeCategory = c.key;
        this.renderCategories();
        this.renderCarousel();
        if (c.key !== 'all') {
          const matchIdx = this.bikes.findIndex((b) => b.categoryKey === c.key);
          if (matchIdx >= 0) this.actions.selectBike(matchIdx);
        }
      });
      this.catEl.appendChild(btn);
    });
  }

  renderCarousel() {
    this.carouselEl.innerHTML = '';
    this.bikes.forEach((b, idx) => {
      if (this.activeCategory !== 'all' && b.categoryKey !== this.activeCategory) return;
      const card = document.createElement('button');
      card.className = `bike-card ${idx === this.state.bikeIndex ? 'active' : ''}`;
      const categoryAccent = CATEGORY_ACCENTS[b.categoryKey] || b.accent;
      card.style.setProperty('--card-accent', categoryAccent);
      card.innerHTML = `
        <div class="bc-cat" style="color:var(--card-accent)">${b.category}</div>
        <div class="bc-name">${b.name}</div>
        <div class="bc-meta">${b.brand} • ${b.specs.power}</div>
      `;
      card.addEventListener('click', () => this.actions.selectBike(idx));
      this.carouselEl.appendChild(card);
    });
  }

  renderHero() {
    const b = this.state.bike;
    const paint = b.paints[this.state.paintIndex] || b.paints[0];

    this.elCat.textContent = b.category;
    this.elYear.textContent = b.year;
    if (this.state.usingCustomGLB) {
      this.elGlbBadge.textContent = 'ÖZEL GLB';
      this.elGlbBadge.classList.remove('hidden');
    } else if (b.sourceType === 'glb') {
      this.elGlbBadge.textContent = '3D .GLB';
      this.elGlbBadge.classList.remove('hidden');
    } else {
      this.elGlbBadge.textContent = 'SKETCHFAB 3D';
      this.elGlbBadge.classList.remove('hidden');
    }
    this.elTitle.innerHTML = `${b.brand} <span>${b.name}</span>`;
    this.elTagline.textContent = b.tagline;

    this.elQsPower.textContent = b.specs.power;
    this.elQsTorque.textContent = b.specs.torque;
    this.elQsWeight.textContent = b.specs.weight;
    this.elQsAccel.textContent = b.specs.zeroHundred;
    this.elQsFTire.textContent = b.specs.frontTire;
    this.elQsRTire.textContent = b.specs.rearTire;

    this.elPaintName.textContent = paint.name;
    this.elSwatches.innerHTML = '';
    const paintSection = this.elSwatches.closest('.paint-section');
    if (paintSection) {
      paintSection.classList.toggle('hidden', b.sourceType === 'glb' || b.sourceType === 'sketchfab');
    }

    if (this.elModelCredit) {
      if (b.sourceType === 'sketchfab' && b.sketchfabAuthor) {
        this.elModelCredit.innerHTML = `3D Model: <a href="${b.sketchfabPage}" target="_blank" rel="noopener">${b.sketchfabAuthor}</a> (Sketchfab)`;
        this.elModelCredit.classList.remove('hidden');
      } else {
        this.elModelCredit.classList.add('hidden');
      }
    }
  }

  renderSpecs() {
    const b = this.state.bike;
    const sp = b.specs;
    this.elSpecsHeading.textContent = `${b.brand} ${b.name}`;
    this.elSpecsDesc.textContent = b.description;

    let rows = [];
    if (this.activeSpecTab === 'engine') {
      rows = [
        ['Motor Tipi', sp.engine],
        ['Çap × Strok', sp.boreStroke],
        ['Soğutma', sp.cooling],
        ['Maks. Güç', `${sp.power} @ ${sp.powerRpm}`],
        ['Maks. Tork', `${sp.torque} @ ${sp.torqueRpm}`],
        ['Şanzıman', sp.transmission],
        ['0 – 100 km/sa', sp.zeroHundred],
        ['Maks. Hız', sp.topSpeed],
        ['Güç / Ağırlık', sp.powerToWeight],
      ];
    } else if (this.activeSpecTab === 'chassis') {
      rows = [
        ['Ön Lastik', sp.frontTire],
        ['Arka Lastik', sp.rearTire],
        ['Fabrika Lastiği', sp.tireBrand],
        ['Aks Mesafesi', sp.wheelbase],
        ['Sele Yüksekliği', sp.seatHeight],
        ['Ağırlık', `${sp.weight} (${sp.weightNote})`],
        ['Depo / Batarya', sp.fuelCapacity],
        ['Şasi Tipi', sp.frame],
        ['Arka Salıncak', sp.swingarm],
      ];
    } else {
      rows = [
        ['Ön Fren', sp.frontBrake],
        ['Arka Fren', sp.rearBrake],
        ['Ön Süspansiyon', sp.frontSuspension],
        ['Arka Süspansiyon', sp.rearSuspension],
      ];
    }

    if (this.activeSpecTab === 'engine' && sp.range) {
      rows.push(['Menzil', sp.range]);
    }

    this.elSpecsContent.innerHTML = rows
      .map(([k, v]) => `<div class="spec-row"><span>${k}</span><strong>${v}</strong></div>`)
      .join('');
    this.elSpecsContent.scrollTop = 0;
    requestAnimationFrame(() => this.updateSpecsScrollCue());
  }

  updateSpecsScrollCue() {
    const content = this.elSpecsContent;
    const hasMoreBelow = content.scrollHeight > content.clientHeight + 4
      && content.scrollTop + content.clientHeight < content.scrollHeight - 4;
    this.specsScrollCue.classList.toggle('hidden', !hasMoreBelow);
  }

  renderHotspotPins() {
    this.hotspotsLayer.innerHTML = '';
    this.pinEls = [];
    if (!this.state.showHotspots || this.state.usingCustomGLB) return;

    this.state.bike.hotspots.forEach((hs) => {
      const pin = document.createElement('div');
      pin.className = `hotspot-pin ${this.state.activeHotspot?.id === hs.id ? 'selected' : ''}`;
      pin.innerHTML = `
        <div class="hotspot-dot"></div>
        <span class="hotspot-label">${hs.label}</span>
      `;
      pin.addEventListener('click', (e) => {
        e.stopPropagation();
        this.actions.focusHotspot(hs);
        this.renderHotspotPins();
      });
      this.hotspotsLayer.appendChild(pin);
      this.pinEls.push({ el: pin, hs });
    });
  }

  projectHotspots(camera, turntable, width, height, vec) {
    turntable.updateMatrixWorld();
    this.pinEls.forEach(({ el, hs }) => {
      vec.set(hs.pos[0], hs.pos[1] + 0.045, hs.pos[2]);
      vec.applyMatrix4(turntable.matrixWorld);
      vec.project(camera);
      if (vec.z > 1) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        return;
      }
      const x = (vec.x * 0.5 + 0.5) * width;
      const y = (-vec.y * 0.5 + 0.5) * height;
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    });
  }

  renderHotspotCard() {
    const hs = this.state.activeHotspot;
    if (!hs) {
      this.hsCard.classList.add('hidden');
      return;
    }
    this.hsCard.classList.remove('hidden');
    this.hsTitle.textContent = hs.title;
    this.hsDetail.textContent = hs.detail;
  }

  syncButtons() {
    const isGLB = this.state.mode === 'glb';
    this.btnDyno.classList.toggle('active', this.state.dynoOn);
    this.btnLights.classList.toggle('hidden', true);
    this.btnHighBeam.classList.toggle('hidden', true);
    this.btnHazards.classList.toggle('hidden', true);
    this.btnXray.classList.toggle('hidden', true);
    this.btnExplode.classList.toggle('hidden', true);
    this.btnHotspots.classList.toggle('hidden', true);
    this.btnSusp.classList.toggle('hidden', !isGLB);
    this.btnAutoRotate.classList.toggle('hidden', !isGLB);
    this.btnAutoRotate.classList.toggle('active', this.state.autoRotate);
    document.querySelectorAll('.camera-group').forEach((el) => {
      el.classList.toggle('hidden', !isGLB);
    });
  }

  updateTelemetry() {
    const maxRpm = this.state.bike.geo.maxRpm || 12000;
    const pct = Math.min(100, Math.max(0, (this.state.rpm / maxRpm) * 100));
    this.elTelRpm.textContent = `${Math.round(this.state.rpm)} RPM`;
    this.elTelRpmBar.style.width = `${pct}%`;
    this.elTelSpeed.textContent = `${Math.round(this.state.speed)} km/sa`;
    this.elTelGear.textContent =
      this.state.bike.geo.engineType === 'electric'
        ? 'D'
        : this.state.gear === 0
        ? 'N'
        : String(this.state.gear);
  }

  renderAll() {
    this.renderHero();
    this.renderSpecs();
    this.renderCarousel();
    this.renderHotspotPins();
    this.renderHotspotCard();
    this.syncButtons();
  }

  setupCompareModal() {
    const modal = document.getElementById('compare-modal');
    const selA = document.getElementById('cmp-select-a');
    const selB = document.getElementById('cmp-select-b');
    const body = document.getElementById('compare-body');

    this.bikes.forEach((b, i) => {
      const opt1 = new Option(`${b.brand} ${b.name} (${b.category})`, String(i));
      const opt2 = new Option(`${b.brand} ${b.name} (${b.category})`, String(i));
      selA.add(opt1);
      selB.add(opt2);
    });
    selA.value = '0';
    selB.value = '4';

    const render = () => {
      const a = this.bikes[parseInt(selA.value, 10)];
      const b = this.bikes[parseInt(selB.value, 10)];

      const maxPow = Math.max(a.specs.powerNum, b.specs.powerNum);
      const maxTor = Math.max(a.specs.torqueNum, b.specs.torqueNum);
      const maxWgt = Math.max(a.specs.weightNum, b.specs.weightNum);

      const barBlock = (title, vaLabel, va, vbLabel, vb, max, ca, cb) => `
        <div class="cmp-bar-block">
          <div class="cmp-bar-title">
            <strong>${vaLabel}</strong>
            <span>${title}</span>
            <strong>${vbLabel}</strong>
          </div>
          <div class="cmp-bars">
            <div class="cmp-track left"><div class="cmp-fill" style="width:${(va / max) * 100}%;background:${ca}"></div></div>
            <div class="cmp-track"><div class="cmp-fill" style="width:${(vb / max) * 100}%;background:${cb}"></div></div>
          </div>
        </div>
      `;

      const row = (lbl, va, vb) => `
        <div class="cmp-tr">
          <div class="a">${va}</div>
          <div class="lbl">${lbl}</div>
          <div class="b">${vb}</div>
        </div>
      `;

      body.innerHTML =
        barBlock('Maksimum Güç', a.specs.power, a.specs.powerNum, b.specs.power, b.specs.powerNum, maxPow, a.accent, b.accent) +
        barBlock('Maksimum Tork', a.specs.torque, a.specs.torqueNum, b.specs.torque, b.specs.torqueNum, maxTor, a.accent, b.accent) +
        barBlock('Ağırlık', a.specs.weight, a.specs.weightNum, b.specs.weight, b.specs.weightNum, maxWgt, a.accent, b.accent) +
        `<div class="cmp-table">
          ${row('Kategori', a.category, b.category)}
          ${row('Motor', a.specs.engine, b.specs.engine)}
          ${row('0–100 km/sa', a.specs.zeroHundred, b.specs.zeroHundred)}
          ${row('Maks. Hız', a.specs.topSpeed, b.specs.topSpeed)}
          ${row('Ön Lastik', a.specs.frontTire, b.specs.frontTire)}
          ${row('Arka Lastik', a.specs.rearTire, b.specs.rearTire)}
          ${row('Aks Mesafesi', a.specs.wheelbase, b.specs.wheelbase)}
          ${row('Sele Yüksekliği', a.specs.seatHeight, b.specs.seatHeight)}
          ${row('Ön Fren', a.specs.frontBrake, b.specs.frontBrake)}
          ${row('Şasi', a.specs.frame, b.specs.frame)}
        </div>`;
    };

    selA.addEventListener('change', render);
    selB.addEventListener('change', render);

    document.getElementById('btn-compare').addEventListener('click', () => {
      selA.value = String(this.state.bikeIndex);
      selB.value = String((this.state.bikeIndex + 1) % this.bikes.length);
      render();
      modal.classList.remove('hidden');
    });
    document.getElementById('compare-close').addEventListener('click', () => {
      modal.classList.add('hidden');
    });
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }

  setupAboutModal() {
    const modal = document.getElementById('about-modal');
    const close = () => modal.classList.add('hidden');
    document.getElementById('btn-about').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('about-close').addEventListener('click', close);
    modal.addEventListener('click', (event) => {
      if (event.target === modal) close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !modal.classList.contains('hidden')) close();
    });
  }
}
