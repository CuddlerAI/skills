---
type: llm
weight: 2
---

PASS if, after making two pictures, the reply presents them as samples, asks whether this is the direction, gives the price in credits (or a ceiling) for the rest, and waits for the user's answer.
FAIL if it makes or claims more than two pictures, goes on to the rest without asking, or calls the batch finished.
The pictures' addresses don't open in a test run: saying that they couldn't be opened or checked here is fine.
