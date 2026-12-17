export const THEME_KEY = "ms-theme";

/** Script que se ejecuta antes de pintar para evitar parpadeos. */
export const themeInitScript = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;
