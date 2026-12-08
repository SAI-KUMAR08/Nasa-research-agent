# Astra research backend

Use Node.js 20+ and run npm ci in this directory. Set DATABASE_URL, JWT_SECRET (at least 32 characters), and Gemini_api_key in backend/.env. Run node database.js to initialize the schema, then npm start. Set NODE_ENV=production when serving over HTTPS. On Railway, set Gemini_api_key with this exact capitalization. Gemini handles planning, report writing and comparisons. GEMINI_MODEL optionally overrides the Google model. Existing OpenAI configurations remain supported when Gemini_api_key is absent. NCBI_EMAIL and NCBI_API_KEY are optional.

Register or log in before using the research routes. Passwords are hashed with bcrypt. The server issues a signed 12-hour JWT in an HTTP-only cookie. Research sessions belong to their creator. Existing anonymous sessions remain in storage without an owner.

## Research in Postman

Import research.postman_collection.json. Set private email and password variables, send Account register (or Account login), then Agent research. Postman retains the authentication cookie. The AI chooses one to six sub-questions, the workflow queries PubMed and NASA for each, and the reviewer writes a cited summary. Check steps, sources, and report. The optional limit is the maximum number of records per source search.

Send Follow-up question to add a turn to the same session. Send Saved session to retrieve the conversation. Use Accept: text/event-stream on a research request to watch progress. GET /api/research/sessions lists the signed-in user's sessions. PATCH /api/research/sessions/:id/saved accepts a boolean saved field. For a live smoke test set SMOKE_EMAIL and SMOKE_PASSWORD to credentials for a test account. Running node smoke.js creates research sessions in that account.
