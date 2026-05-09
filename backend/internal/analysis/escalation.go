package analysis

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/Patrick2402/helixs/internal/models"
)

// escalation vectors — actions that allow privilege escalation
var escalationVectors = []struct {
	Actions     []string
	Description string
	Severity    string
}{
	{
		Actions:     []string{"iam:CreatePolicyVersion"},
		Description: "Can create new IAM policy versions — allows overwriting existing policies with admin access",
		Severity:    "CRITICAL",
	},
	{
		Actions:     []string{"iam:SetDefaultPolicyVersion"},
		Description: "Can set default policy version — can activate an older permissive version",
		Severity:    "CRITICAL",
	},
	{
		Actions:     []string{"iam:PassRole", "ec2:RunInstances"},
		Description: "Can launch EC2 with a privileged role attached — instance can use that role",
		Severity:    "CRITICAL",
	},
	{
		Actions:     []string{"iam:PassRole", "lambda:CreateFunction", "lambda:InvokeFunction"},
		Description: "Can create Lambda with privileged role — function inherits that role's permissions",
		Severity:    "CRITICAL",
	},
	{
		Actions:     []string{"iam:CreateAccessKey"},
		Description: "Can create access keys for other IAM users — may create keys for admin users",
		Severity:    "CRITICAL",
	},
	{
		Actions:     []string{"iam:UpdateLoginProfile"},
		Description: "Can change console password for other IAM users",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:AttachUserPolicy"},
		Description: "Can attach arbitrary policies to IAM users",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:AttachGroupPolicy"},
		Description: "Can attach arbitrary policies to IAM groups",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:AttachRolePolicy"},
		Description: "Can attach arbitrary policies to IAM roles",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:PutUserPolicy"},
		Description: "Can add inline policies to IAM users",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:PutGroupPolicy"},
		Description: "Can add inline policies to IAM groups",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:PutRolePolicy"},
		Description: "Can add inline policies to IAM roles",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"iam:AddUserToGroup"},
		Description: "Can add users to IAM groups — can add self to an admin group",
		Severity:    "HIGH",
	},
	{
		Actions:     []string{"sts:AssumeRole"},
		Description: "Can assume other roles — may chain to higher-privilege roles",
		Severity:    "MEDIUM",
	},
	{
		Actions:     []string{"iam:UpdateAssumeRolePolicy"},
		Description: "Can modify role trust policies — can allow self to assume privileged roles",
		Severity:    "HIGH",
	},
}

type PolicyDocument struct {
	Version   string      `json:"Version"`
	Statement []Statement `json:"Statement"`
}

type Statement struct {
	Effect    string      `json:"Effect"`
	Action    interface{} `json:"Action"`
	Resource  interface{} `json:"Resource"`
	Principal interface{} `json:"Principal,omitempty"`
}

func (s Statement) Actions() []string {
	switch v := s.Action.(type) {
	case string:
		return []string{v}
	case []interface{}:
		var actions []string
		for _, a := range v {
			if str, ok := a.(string); ok {
				actions = append(actions, str)
			}
		}
		return actions
	}
	return nil
}

func AnalyzeEscalation(snapshot *models.IAMSnapshot, accountDBID string) []models.Finding {
	var findings []models.Finding

	// build a map of policy ARN → effective actions
	policyActions := buildPolicyActionMap(snapshot.Policies)

	// check each user
	for _, user := range snapshot.Users {
		allActions := resolveUserActions(user, snapshot, policyActions)
		for _, vector := range escalationVectors {
			if hasAllActions(allActions, vector.Actions) {
				findings = append(findings, models.Finding{
					AccountID:   accountDBID,
					Type:        "PRIV_ESC",
					Severity:    vector.Severity,
					Title:       fmt.Sprintf("Privilege escalation path: %s", user.UserName),
					Description: vector.Description,
					Resource:    user.ARN,
					Status:      "open",
				})
			}
		}
	}

	// check each role
	for _, role := range snapshot.Roles {
		if isServiceLinkedRole(role.ARN) {
			continue
		}
		allActions := resolveRoleActions(role, policyActions)
		for _, vector := range escalationVectors {
			if hasAllActions(allActions, vector.Actions) {
				findings = append(findings, models.Finding{
					AccountID:   accountDBID,
					Type:        "PRIV_ESC",
					Severity:    vector.Severity,
					Title:       fmt.Sprintf("Privilege escalation path: %s", role.RoleName),
					Description: vector.Description,
					Resource:    role.ARN,
					Status:      "open",
				})
			}
		}
	}

	return findings
}

func buildPolicyActionMap(policies []models.IAMPolicy) map[string][]string {
	result := make(map[string][]string)
	for _, p := range policies {
		actions := extractActions(p.Document)
		result[p.ARN] = actions
	}
	return result
}

func extractActions(document string) []string {
	if document == "" {
		return nil
	}
	var doc PolicyDocument
	if err := json.Unmarshal([]byte(document), &doc); err != nil {
		return nil
	}
	var actions []string
	for _, stmt := range doc.Statement {
		if strings.EqualFold(stmt.Effect, "Allow") {
			actions = append(actions, stmt.Actions()...)
		}
	}
	return actions
}

func resolveUserActions(user models.IAMUser, snapshot *models.IAMSnapshot, policyMap map[string][]string) []string {
	var actions []string

	for _, arn := range user.AttachedPolicies {
		actions = append(actions, policyMap[arn]...)
	}

	// resolve group policies
	for _, groupName := range user.Groups {
		for _, g := range snapshot.Groups {
			if g.GroupName == groupName {
				for _, arn := range g.AttachedPolicies {
					actions = append(actions, policyMap[arn]...)
				}
			}
		}
	}

	return actions
}

func resolveRoleActions(role models.IAMRole, policyMap map[string][]string) []string {
	var actions []string
	for _, arn := range role.AttachedPolicies {
		actions = append(actions, policyMap[arn]...)
	}
	return actions
}

func hasAllActions(userActions []string, required []string) bool {
	for _, req := range required {
		if !hasAction(userActions, req) {
			return false
		}
	}
	return true
}

func hasAction(actions []string, target string) bool {
	target = strings.ToLower(target)
	for _, a := range actions {
		a = strings.ToLower(a)
		if a == target || a == "*" || a == "iam:*" {
			return true
		}
		// wildcard match: iam:* matches iam:CreatePolicyVersion
		if strings.HasSuffix(a, "*") {
			prefix := strings.TrimSuffix(a, "*")
			if strings.HasPrefix(target, prefix) {
				return true
			}
		}
	}
	return false
}
