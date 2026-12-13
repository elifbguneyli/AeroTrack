# Worked example 2 (Lucas): Gherkin for D-10 (ordinary users)
```gherkin
Scenario: Viewer cannot see privileged Agent Console controls
  Given I am signed in as a viewer
  When I open AI Experts
  Then I do not see "Propose change", "Approve" or "Merge" and privileged agents are not listed
Scenario: Viewer calling the commit function directly is refused
  Given a valid viewer session token
  When POST /.netlify/functions/commit-proposal is called
  Then the response is 403 and an audit event "denied" is recorded
Scenario: Nobody can change their own role
  Given I am signed in as a viewer
  When I update my row in user_roles to super_admin
  Then the update affects 0 rows
```
