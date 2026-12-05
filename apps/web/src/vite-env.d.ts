/** Variables de build lues par le frontend (voir vite.config.ts). */
interface ImportMetaEnv {
  /** L'API à laquelle parle le frontend : « simulee », la seule qui existe (D-01). */
  readonly VITE_API?: string;
}
