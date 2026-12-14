import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{getSession:async()=>({data:{session:{access_token:'test-session'}}})}}}));
import { studyAi } from './studyAi';
const stream=(text:string,size=1)=>new Response(new ReadableStream({start(c){for(let i=0;i<text.length;i+=size)c.enqueue(new TextEncoder().encode(text.slice(i,i+size)));c.close();}}),{status:200});
afterEach(()=>vi.unstubAllGlobals());
describe('Study AI completion',()=>{
 it('reassembles split stream lines and only returns completed output',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>stream('data: {"text":"Cell "}\n\ndata: {"text":"division"}\n\ndata: {"done":true}\n\n')));expect(await studyAi('topics','Biology','Notes covering cell division.')).toBe('Cell division');});
 it('never reports truncated stream as successful generation',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>stream('data: {"text":"Partial reply"}\n\n')));await expect(studyAi('topics','Biology','Notes covering cell division.')).rejects.toThrow('stopped early');});
 it('clears failed stream through explicit error rather than partial success',async()=>{vi.stubGlobal('fetch',vi.fn(async()=>stream('data: {"text":"Partial"}\n\ndata: {"error":"Response could not finish."}\n\n')));await expect(studyAi('topics','Biology','Notes covering cell division.')).rejects.toThrow('could not finish');});
});
