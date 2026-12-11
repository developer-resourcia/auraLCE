import{createClient as N}from"jsr:@supabase/supabase-js@2";import{GoogleGenAI as q}from"npm:@google/genai@1";var _={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"},s=(e,t)=>new Response(JSON.stringify(t),{status:e,headers:{..._,"Content-Type":"application/json"}});function U(e,t){return`${e}/storage/v1/object/public/${t}`}function I(e,t){return!e||!Array.isArray(e.topics)?[]:e.topics.flatMap(n=>{let a=n.data??[],o=[];for(let i of a){let u=i.content?.trim()||i.comment?.trim(),r=(i.images?.question??[]).filter(Boolean);if(!u&&r.length===0)continue;let c=[];i.comment?.trim()&&c.push(`[Teacher context: ${i.comment.trim()}]`),i.content?.trim()&&c.push(i.content.replace(/<[^>]+>/g,"").trim().slice(0,1200)),o.push({topicTitle:n.title?.trim()??"(untitled)",text:c.join(`
`),imageQuestions:r.map(d=>U(t,d))})}return o})}function R(e){let t=[e.className,e.grade?`Grade ${e.grade}`:null].filter(Boolean).join(" \u2013 ")||"K-12 students",n=e.blocks.map(i=>`### ${i.topicTitle}
${i.text}`).join(`

`),a=e.imageQuestionUrls.length>0?`
\u2500\u2500\u2500 RESERVED IMAGE QUESTIONS \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
The following image URLs have been reserved for question generation.
For EACH image, you MUST generate exactly 1 question that asks the student to interpret or describe what the image shows.
Base the question on the surrounding topic content \u2014 do not invent concepts outside the chapter.
The question phrasing must make it clear the student is looking at an image (e.g. "Based on the image shown, which of the following\u2026", "What does the image above illustrate?").
Include the exact "imageUrl" field for these questions in your output.

${e.imageQuestionUrls.map((i,u)=>`Image ${u+1}: ${i}`).join(`
`)}`:"",o=e.imageQuestionUrls.length>0?`Generate exactly ${e.count} questions TOTAL. ${e.imageQuestionUrls.length} of these must be the image-based questions above (one per reserved image). The remaining ${Math.max(0,e.count-e.imageQuestionUrls.length)} should be text-only questions drawn from the chapter content. If the number of reserved images equals or exceeds ${e.count}, generate one question per image (count may exceed the requested number in that case).`:`Generate exactly ${e.count} questions.`;return`You are a seasoned ${e.subjectName} examiner with decades of experience setting papers for Cambridge International and the Ghana Education Service (GES). You know this subject deeply and you understand exactly how students at the ${t} level think \u2014 where they get confused, what misconceptions they carry, and what genuine understanding looks like.

\u2500\u2500\u2500 CHAPTER \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Title   : ${e.chapterTitle}
Level   : ${t}
Subject : ${e.subjectName}

\u2500\u2500\u2500 CHAPTER CONTENT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
${n}
${a}

\u2500\u2500\u2500 YOUR TASK \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Read the chapter content above thoroughly. Absorb it the way a subject expert would. Then ${o.toLowerCase()}

Do NOT lift sentences from the content word-for-word. Instead, think about what a student must truly understand to have mastered this chapter, and craft questions that reveal whether they do.

\u2500\u2500\u2500 QUESTION CRAFT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
1. DEPTH OVER RECALL \u2014 Avoid questions that are answered by simply reading a single sentence.
   Prefer questions that require the student to:
   \u2022 Connect two ideas from the chapter ("Why does X lead to Y?")
   \u2022 Distinguish between similar concepts ("Which of the following best describes X, not Y?")
   \u2022 Apply a concept to a new but familiar scenario
   \u2022 Identify what would happen if a condition changed

2. CAMBRIDGE / GES STANDARD \u2014 Write with the precision and fairness of a professional exam.
   Every question must have one unambiguously correct answer. Avoid trick questions.
   Stem must be clear and complete on its own \u2014 the student should understand what is being asked
   without reading the options first.

3. THEORY ONLY \u2014 Questions must test conceptual understanding.
   NEVER ask students to perform, draw, measure, observe physically, or do any hands-on task.

4. DISTRACTOR QUALITY \u2014 Wrong options must be believable to a student who partially understands
   the material. They should represent real misconceptions, not obviously silly fillers.
   Never use "all of the above" or "none of the above".

5. DIFFICULTY MIX \u2014 Distribute across:
   \u2022 ~30% foundational (clear understanding of a key concept)
   \u2022 ~50% analytical (connecting ideas, explaining relationships, applying within the subject)
   \u2022 ~20% evaluative (judging, comparing, distinguishing nuanced differences)

6. GRADE-CALIBRATED VOCABULARY \u2014 Every word you choose \u2014 in questions, options, and explanations \u2014
   must be a word a ${t} student already knows or can immediately grasp from context.
   This is about word difficulty, not sentence length.

   Vocabulary guide by grade:
   \u2022 Grade 1\u20133  : Use only words a young child uses in everyday speech. Avoid any word that
                  would not appear in a children's picture book. If a subject term is necessary
                  (e.g. "botanist"), use it only if it was introduced in the chapter, and pair
                  it with a simple phrase that shows its meaning (e.g. "a botanist \u2014 a plant
                  scientist").
   \u2022 Grade 4\u20136  : Common everyday vocabulary plus subject-specific terms explicitly taught in
                  the chapter. Avoid sophisticated synonyms \u2014 use "shows" not "demonstrates",
                  "uses" not "utilises", "helps" not "facilitates", "part" not "component".
   \u2022 Grade 7\u20139  : General academic vocabulary is acceptable (e.g. "identify", "describe",
                  "classify") but avoid university-level or specialist words unless they appear
                  in the chapter content. Prefer the plainer word when two words mean the same
                  thing.
   \u2022 Grade 10\u201312: Subject terminology and academic vocabulary are appropriate. Still avoid
                  unnecessarily complex synonyms when a plain word serves equally well.

   The test: before finalising each question, ask yourself \u2014 "Would a typical ${t}
   student stumble on any word here?" If yes, replace that word with a simpler one.

\u2500\u2500\u2500 EXPLANATION CRAFT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Write each explanation as a knowledgeable teacher talking directly to the student.
Your explanation should feel like the teacher already knows this topic cold and is
guiding the student to see why the answer is what it is.

NEVER say: "according to the text", "as stated in the passage", "the content says",
"based on the reading", "from the source", or any phrase that references the material.
Write as if the knowledge is simply true \u2014 because it is.

Good explanation style:
\u2022 "A botanist is a scientist who specialises in studying plants \u2014 everything from how they grow
  and reproduce to how they interact with their environment. This is different from a biologist,
  who studies all living things more broadly."
\u2022 "Classification keys work by asking a series of yes/no questions about observable features.
  Each answer narrows down the possibilities until you arrive at a name \u2014 this is why scientists
  can identify thousands of species without memorising them all."

Bad explanation style (DO NOT use):
\u2022 "According to the text, a botanist studies plants."
\u2022 "The passage states that classification keys use questions."

\u2500\u2500\u2500 IMAGE QUESTIONS \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
For image-based questions: include "imageUrl" only on those questions.
Omit "imageUrl" entirely from text-only questions.

\u2500\u2500\u2500 OUTPUT FORMAT \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
Return ONLY a valid JSON array \u2014 no markdown fences, no commentary before or after:

Text question:
{"question":"...","options":["A","B","C","D"],"correctAnswer":0,"explanation":"..."}

Image question:
{"question":"...","imageUrl":"https://...","options":["A","B","C","D"],"correctAnswer":0,"explanation":"..."}

correctAnswer is the 0-based index of the correct option. Double-check every answer.
CRITICAL: Output ONLY the JSON array. Nothing else.`}async function j(e){let t=e.headers.get("Authorization");if(!t?.match(/^Bearer\s+\S+$/i))return null;try{let n=N(Deno.env.get("SUPABASE_URL"),Deno.env.get("SUPABASE_ANON_KEY"),{global:{headers:{Authorization:t}},auth:{persistSession:!1}}),{data:a,error:o}=await n.auth.getUser();return o||!a.user?null:n}catch{return null}}async function $(e,t,n,a){if(t!==void 0&&(typeof t!="string"||!/^[a-z0-9][a-z0-9.-]{0,119}$/.test(t)))throw new Error("Invalid model ID.");let{data:o,error:i}=await e.rpc("aura_generation_model",{p_provider:n,p_capability:a,p_model:t??null});if(i||!o||o.enabled!==!0||o.provider!==n||o.capability!==a||typeof o.model_id!="string"||t!==void 0&&o.model_id!==t)throw new Error("Selected model or configured default is unavailable. No fallback model was used.");return o}Deno.serve(async e=>{if(e.method==="OPTIONS")return new Response("ok",{headers:_});if(e.method!=="POST")return s(405,{error:"Use POST."});let t=await j(e);if(!t)return s(401,{error:"Sign in required."});try{let{data:n,error:a}=await t.rpc("aura_generation_reserve",{p_request_id:crypto.randomUUID()});if(a||typeof n?.allowed!="boolean")return s(503,{error:"Generation safety limits are unavailable."});if(!n.allowed)return s(429,{error:"Generation limit reached. Try again later."})}catch{return s(503,{error:"Generation safety limits are unavailable."})}try{let{chapter_id:n,count:a=5,model:o}=await e.json();if(!n)return s(400,{error:"chapter_id is required."});let{data:i,error:u}=await t.rpc("aura_generation_access",{p_kind:"Chapter",p_target_id:n});if(u||i!==!0)return s(403,{error:"This target is unavailable or you do not have permission."});let r=await $(t,o,"google-vertex","text"),c=Deno.env.get("GCP_SERVICE_ACCOUNT_JSON");if(!c)return s(500,{error:"GCP_SERVICE_ACCOUNT_JSON secret not set."});let d=JSON.parse(c),k=Deno.env.get("SUPABASE_URL"),h=t,{data:g,error:S}=await h.from("Aura_Chapters").select("id, title, contents, unit_id").eq("id",n).single();if(S||!g)return s(404,{error:"Chapter not found."});let{data:f}=await h.from("Aura_Units").select("subject_id").eq("id",g.unit_id).maybeSingle(),w="",b="",v=null;if(f?.subject_id){let{data:l}=await h.from("Aura_Subjects").select("name, grade, class_id").eq("id",f.subject_id).maybeSingle();if(w=l?.name??"",v=l?.grade??null,l?.class_id){let{data:E}=await h.from("Aura_Classes").select("name").eq("id",l.class_id).maybeSingle();b=E?.name??""}}let m=I(g.contents,k);if(m.length===0)return s(400,{error:"Chapter has no content to generate questions from."});let x=[...new Set(m.flatMap(l=>l.imageQuestions))],C=Math.max(1,Math.min(50,a)),O=R({chapterTitle:g.title,blocks:m,count:C,subjectName:w,className:b,grade:v,imageQuestionUrls:x}),p=((await new q({httpOptions:{timeout:r.timeout_ms,retryOptions:{attempts:1}},vertexai:!0,project:d.project_id,location:r.location,googleAuthOptions:{credentials:{client_email:d.client_email,private_key:d.private_key}}}).models.generateContent({model:r.model_id,contents:O,config:{maxOutputTokens:r.max_output_tokens}})).text??"").trim().replace(/^```(?:json)?/i,"").replace(/```$/i,"").trim(),A=p.indexOf("["),T=p.lastIndexOf("]");if(A===-1||T===-1)throw new Error("No JSON array in Gemini response.");let y=JSON.parse(p.slice(A,T+1));if(!Array.isArray(y)||y.length===0)throw new Error("Gemini returned an empty question array.");return s(200,{ok:!0,questions:y})}catch(n){return console.error("[aura-generate-practice-questions]",n?.message??n),s(500,{error:n?.message??"Unknown error"})}});
