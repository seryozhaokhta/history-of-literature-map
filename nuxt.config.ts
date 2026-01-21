// nuxt.config.ts
export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: true },
  css: ['~/css/main.css'],
  app: {
    head: {
      title: 'История литературы',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'description', content: 'Интерактивная карта истории литературы: где и когда появлялись произведения и школы.' },
      ],
    },
  },
})
