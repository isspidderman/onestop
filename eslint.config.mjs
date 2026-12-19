import next from "eslint-config-next";

const config = [{ ignores: ["legacy-vite-prototype/**", ".next/**", "drizzle/**"] }, ...next];
export default config;
