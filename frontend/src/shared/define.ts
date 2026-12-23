/** Registriert ein Element nur einmal (das Modul kann nach einem Update doppelt geladen werden). */
export const define = (name: string, element: CustomElementConstructor): void => {
  if (!customElements.get(name)) customElements.define(name, element);
};

export const logVersion = (name: string): void =>
  console.info(`%c ${name} %c ${__VERSION__} `, "background:#E8701E;color:#fff", "background:#333;color:#fff");
