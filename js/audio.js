/* ==========================================================================
   IAN IACONO — SOUND PORTFOLIO
   audio.js — control global de sonido

   Es el UNICO lugar del sitio donde se prende o apaga el audio: el boton
   (puede haber mas de uno -- ver mas abajo) y la barra que estan en el
   header. Controla el reel del inicio y, en la grilla de proyectos, el
   video que estes mirando con el mouse en ese momento. Los embeds de
   YouTube y Spotify de las paginas de cada proyecto tienen sus propios
   controles nativos y quedan fuera de esto.

   Por como funcionan los navegadores, el sonido siempre arranca apagado:
   hace falta un click real (en este boton) para que el sitio quede
   habilitado a sonar por el resto de la visita.

   No hace falta tocar este archivo para cambiar textos ni videos.
   ========================================================================== */

(function () {
  "use strict";

  var STORAGE_KEY = "ii-volumen";
  /* Puede haber mas de un control a la vez: el del header y la copia
     movil que se ve debajo del reel (el header en celular recien aparece
     al scrollear). Los dos son completos -- boton + barra -- y los dos
     reflejan y controlan el mismo estado, asi que se buscan TODOS los
     botones y TODAS las barras, sin importar donde viven. Si se agrega
     otro control en cualquier parte del HTML, queda sincronizado solo. */
  /* ".player__volume-btn" es el boton de volumen de adentro del reel: hace
     lo mismo que los otros pero se ve como los botones del video, por eso
     no lleva la clase .audio-control__toggle (que trae otro estilo). */
  var toggles = Array.prototype.slice.call(document.querySelectorAll(".audio-control__toggle, .player__volume-btn"));
  var sliders = Array.prototype.slice.call(document.querySelectorAll(".audio-control__level"));
  if (!toggles.length || !sliders.length) return;

  var state = { muted: true, volume: 0.8 };

  try {
    var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved.volume === "number" && saved.volume > 0) {
      state.volume = Math.min(1, Math.max(0.05, saved.volume));
    }
  } catch (e) { /* localStorage no disponible: seguimos con los valores por defecto */ }

  var listeners = [];

  /* EN IPHONE, PRIMERO SOLO EL BOTON.

     iOS deja prender el sonido con un toque, pero no con un arrastre: si
     lo primero que hacia la persona era mover la barra, no sonaba. Asi
     que al entrar se ve solo el boton, en el centro; al tocarlo se corre
     a su lugar y aparece la barra (ver ".is-solo-boton" en
     css/style.css). */
  var soloBoton = null;
  if (/iP(hone|ad|od)/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    soloBoton = document.querySelector(".audio-control--hero");
    if (soloBoton) soloBoton.classList.add("is-solo-boton");
  }

  /* Guardar el volumen elegido, pero con freno.

     localStorage.setItem es sincronico: frena todo lo demas hasta que
     termina de escribir. Y esto se llamaba en CADA evento de la barra --
     medido, 56 escrituras en un solo arrastre del dedo. En una compu no
     se nota; en un telefono ese goteo de escrituras es justo lo que
     hacia trabar el video mientras se movia la barra.

     Ahora se espera a que la mano se quede quieta un rato y recien ahi
     se escribe una sola vez. Lo que se guarda es el volumen final, que
     es lo unico que importa: los valores intermedios de un arrastre no
     le interesan a nadie. */
  var persistTimer = null;
  function persist() {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      persistTimer = null;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ volume: state.volume })); }
      catch (e) {}
    }, 350);
  }

  function paint() {
    /* Apenas hay sonido, la barra aparece y ya no se vuelve a esconder. */
    if (soloBoton && !state.muted) {
      var fila = soloBoton;
      fila.classList.add("is-abriendo");
      setTimeout(function () { fila.classList.remove("is-abriendo"); }, 550);
      fila.classList.remove("is-solo-boton");
      soloBoton = null;
    }
    toggles.forEach(function (toggle) {
      toggle.setAttribute("aria-pressed", String(!state.muted));
      toggle.setAttribute("aria-label", state.muted ? "Turn on site sound" : "Mute site sound");
    });
    var pct = Math.round(state.volume * 100);
    /* La barra queda siempre activa (nunca "disabled"): arrastrarla es la
       forma mas intuitiva de activar el sonido, ademas del boton. Un input
       deshabilitado tambien desaparece de la navegacion por teclado, y no
       queremos que el volumen se pueda perder de esa forma. */
    var shown = state.muted ? 0 : pct;
    sliders.forEach(function (slider) {
      slider.value = String(shown);
      slider.classList.toggle("is-muted", state.muted);
      slider.style.setProperty("--level", shown + "%");
      /* Numero sin unidad, para que el CSS pueda usarlo en un calc() y
         hacer que el resplandor de la barra crezca junto con el volumen. */
      slider.style.setProperty("--level-num", String(shown));
      slider.setAttribute("aria-valuetext", state.muted ? "Silenciado" : pct + "%");
    });
  }

  function notify() {
    listeners.forEach(function (fn) { fn(state); });
  }

  /* API publica: player.js la usa para saber cuanto sonido dar al video
     que este activo en cada momento. */
  window.AudioBus = {
    get muted() { return state.muted; },
    get volume() { return state.volume; },
    setMuted: function (value) {
      state.muted = !!value;
      /* Si te habias quedado en 0 arrastrando la barra, al reactivar el
         sonido con el boton hace falta un volumen audible de verdad. */
      if (!state.muted && state.volume <= 0) state.volume = 0.8;
      persist();
      paint();
      notify();
    },
    setVolume: function (value) {
      state.volume = Math.min(1, Math.max(0, value));
      state.muted = state.volume <= 0;
      persist();
      paint();
      notify();
    },
    subscribe: function (fn) { listeners.push(fn); }
  };

  toggles.forEach(function (toggle) {
    /* En iPhone, arrastrar la barra marca el sonido como prendido pero el
       telefono no lo deja salir (solo acepta un toque). Si asi como esta
       se toca el boton, lo que la persona quiere es ESCUCHAR: se destraba
       en vez de silenciar. Se mira al apoyar el dedo, antes de que ese
       mismo toque despierte el motor de audio. */
    var trabado = false;
    toggle.addEventListener("pointerdown", function () {
      var bus = window.AudioBus;
      trabado = !state.muted && !!(bus.sinSalida && bus.sinSalida());
    });
    toggle.addEventListener("click", function () {
      /* Si este toque va a PRENDER el sonido, que entre de a poco. */
      var bus = window.AudioBus;
      if ((trabado || state.muted) && bus.entradaSuave) bus.entradaSuave();
      if (trabado) { trabado = false; window.AudioBus.destrabar(); return; }
      window.AudioBus.setMuted(!state.muted);
    });
  });

  sliders.forEach(function (slider) {
    /* El camino nativo: teclado (flechas) y cualquier navegador donde no
       lleguen los eventos de puntero de mas abajo. */
    slider.addEventListener("input", function () {
      window.AudioBus.setVolume(Number(slider.value) / 100);
    });

    /* Y el arrastre, manejado a mano.

       El <input type="range"> nativo no se comporta igual en todos
       lados: en Chrome podes apoyar el dedo en cualquier parte del riel
       y arrastrar desde ahi, pero en Safari de iPhone el arrastre SOLO
       agarra si tocaste justo la bolita -- si tocaste el riel, la bolita
       salta a ese punto y ahi se queda, no te sigue. Esa diferencia no
       se puede arreglar con CSS, y tampoco se ve probando en Chrome.

       Asi que el arrastre lo calculamos nosotros: donde esta el dedo,
       ahi va la bolita, en todos los navegadores por igual.
       setPointerCapture ademas hace que los movimientos nos sigan
       llegando aunque el dedo se vaya fuera de la barra, que es lo que
       pasa siempre que uno arrastra rapido. */
    var THUMB = 16; /* ancho de la bolita, igual que en el CSS */
    /* La barra de adentro del reel esta parada: ahi se mide de abajo
       hacia arriba. */
    var vertical = slider.getAttribute("aria-orientation") === "vertical";
    var desdeElDedo = function (e) {
      var r = slider.getBoundingClientRect();
      /* El recorrido util no es todo el ancho: la bolita no puede salirse
         del riel, asi que su centro va de THUMB/2 a (ancho - THUMB/2).
         Sin descontarlo, el dedo y la bolita quedan corridos hasta 8px
         en las puntas. */
      var util = (vertical ? r.height : r.width) - THUMB;
      if (util <= 0) return;
      var recorrido = vertical ? r.bottom - e.clientY : e.clientX - r.left;
      var k = (recorrido - THUMB / 2) / util;
      if (k < 0) k = 0;
      if (k > 1) k = 1;
      window.AudioBus.setVolume(k);
    };

    slider.addEventListener("pointerdown", function (e) {
      if (e.button != null && e.button > 0) return; /* click derecho, no */
      try { slider.setPointerCapture(e.pointerId); } catch (err) {}
      /* Para que la barra del reel no se cierre a mitad de un arrastre
         aunque el mouse se vaya afuera (ver css/style.css). */
      slider.classList.add("is-dragging");
      desdeElDedo(e);
      /* Corta el comportamiento nativo (que es el que no sirve en iPhone)
         y de paso evita que al tocar quede el recuadro de seleccion. */
      e.preventDefault();
    });

    slider.addEventListener("pointermove", function (e) {
      var agarrado = false;
      try { agarrado = slider.hasPointerCapture(e.pointerId); } catch (err) {}
      if (!agarrado) return;
      desdeElDedo(e);
      e.preventDefault();
    });

    var soltar = function (e) {
      try { slider.releasePointerCapture(e.pointerId); } catch (err) {}
      /* Y se vuelve a avisar el estado al soltar, aunque no haya
         cambiado nada.

         Es por iOS. Safari solo habilita el audio de una pagina dentro
         de un gesto de la persona, pero no cualquiera: el que cuenta es
         SOLTAR (touchend / click), no apoyar el dedo. Y el arrastre de
         esta barra arranca al apoyar, asi que el motor de audio se
         intentaba prender en el momento equivocado: quedaba dormido, y
         el primer arrastre despues de cargar la pagina no sonaba. Recien
         al segundo —ya con un toque completo encima— aparecia el sonido.

         Por eso se vuelve a avisar al final del gesto. Y se escuchan
         los tres finales posibles, porque no ocurren todos ni en el
         mismo orden: "pointerup" llega ANTES que "touchend", asi que
         por si solo seguiria siendo demasiado temprano para Safari.
         Para todo lo demas esto es inofensivo: repetir el mismo estado
         no cambia nada. */
      notify();
    };
    slider.addEventListener("lostpointercapture", function () {
      slider.classList.remove("is-dragging");
    });
    slider.addEventListener("pointerup", soltar);
    slider.addEventListener("pointercancel", soltar);
    slider.addEventListener("touchend", function () { notify(); });
    slider.addEventListener("click", function () { notify(); });
  });

  paint();
})();
