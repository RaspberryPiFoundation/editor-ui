import "/@vite/client";
import "@vitejs/plugin-react/preamble";

process.env.PUBLIC_URL = new URL(import.meta.url).origin;

import("./web-component.jsx");
