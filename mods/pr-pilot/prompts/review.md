Pull request {{repo}}#{{number}} (branch {{branch}}): {{title}}
{{url}}
Jira ticket: {{jira}}

1. Make sure this folder ({{cwd}}) has the PR's branch checked out and up to date: `gh pr checkout {{number}}`, then pull. If the repo isn't here, tell me instead of cloning.
2. Read every review on the PR: the review summaries (`gh pr view {{number}} --comments`) and the inline review threads (`gh api repos/{{repo}}/pulls/{{number}}/comments`). Focus on threads that are still unresolved.
3. For each piece of feedback, work out what you'd change and why. Don't edit any files yet.
4. Show me the plan: one entry per review point with the reviewer, what they asked, what you'd change, and anything you disagree with or need my decision on.
