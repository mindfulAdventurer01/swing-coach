import {defineConfig} from 'vite';

// Only an explicit regression build includes the retired studio interface.
export default defineConfig(({mode})=>({
 server:{proxy:{'/api':'http://127.0.0.1:8000'}},
 plugins:mode==='studio-test'?[{
  name:'studio-regression-entry',
  transformIndexHtml:{order:'pre',handler:html=>html.replace('/src/main.tsx','/src/studio-test.tsx')}
 }]:[]
}));
