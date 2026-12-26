import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests',testMatch:'online-browser.spec.ts',workers:1,
  use:{baseURL:'http://127.0.0.1:4175',launchOptions:{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort --outDir /tmp/teco-dist-online',url:'http://127.0.0.1:4175',reuseExistingServer:false}
});
