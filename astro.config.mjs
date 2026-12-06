// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import astroMermaid from 'astro-mermaid';

// https://astro.build/config
export default defineConfig({
	site: 'https://sorny92.github.io',
	base: '/info',
	integrations: [
		astroMermaid({
			// Mermaid only enables interactive `click ... href` links with securityLevel 'loose'.
			mermaidConfig: { securityLevel: 'loose' },
		}),
	],
	vite: {
		plugins: [tailwindcss()],
	},
});