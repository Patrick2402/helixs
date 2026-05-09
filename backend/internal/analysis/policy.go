package analysis

import (
	"fmt"
	"strings"

	"github.com/Patrick2402/helixs/internal/models"
)

var dangerousActions = []string{
	"*",
	"iam:*",
	"s3:*",
	"ec2:*",
	"lambda:*",
	"sts:*",
	"cloudformation:*",
	"secretsmanager:*",
	"kms:*",
}

func AnalyzeOverpermissive(snapshot *models.IAMSnapshot, accountDBID string) []models.Finding {
	var findings []models.Finding

	for _, policy := range snapshot.Policies {
		actions := extractActions(policy.Document)

		for _, action := range actions {
			action = strings.ToLower(action)
			for _, dangerous := range dangerousActions {
				if action == dangerous {
					findings = append(findings, models.Finding{
						AccountID:   accountDBID,
						Type:        "OVERPERMISSIVE",
						Severity:    severityForAction(action),
						Title:       fmt.Sprintf("Overly permissive policy: %s", policy.PolicyName),
						Description: fmt.Sprintf("Policy contains wildcard action '%s' — violates least privilege", action),
						Resource:    policy.ARN,
						Status:      "open",
					})
					break
				}
			}
		}
	}

	return findings
}

func AnalyzeMissingMFA(snapshot *models.IAMSnapshot, accountDBID string) []models.Finding {
	var findings []models.Finding

	for _, user := range snapshot.Users {
		if !user.HasMFA {
			findings = append(findings, models.Finding{
				AccountID:   accountDBID,
				Type:        "MISSING_MFA",
				Severity:    "HIGH",
				Title:       fmt.Sprintf("No MFA: %s", user.UserName),
				Description: "IAM user does not have MFA enabled. Console access without MFA is a critical security risk.",
				Resource:    user.ARN,
				Status:      "open",
			})
		}
	}

	return findings
}

func AnalyzeUnusedRoles(snapshot *models.IAMSnapshot, accountDBID string, scannerRoleARN string) []models.Finding {
	var findings []models.Finding

	for _, role := range snapshot.Roles {
		if isServiceLinkedRole(role.ARN) {
			continue
		}
		if role.ARN == scannerRoleARN {
			continue
		}
		if role.LastUsed == nil {
			findings = append(findings, models.Finding{
				AccountID:   accountDBID,
				Type:        "UNUSED_RESOURCE",
				Severity:    "LOW",
				Title:       fmt.Sprintf("Role never used: %s", role.RoleName),
				Description: "IAM role has never been used. Consider removing it to reduce attack surface.",
				Resource:    role.ARN,
				Status:      "open",
			})
		}
	}

	return findings
}

var adminPolicies = []string{
	"arn:aws:iam::aws:policy/AdministratorAccess",
	"arn:aws:iam::aws:policy/IAMFullAccess",
	"arn:aws:iam::aws:policy/PowerUserAccess",
}

func AnalyzeDirectAdminAttachment(snapshot *models.IAMSnapshot, accountDBID string) []models.Finding {
	var findings []models.Finding

	for _, user := range snapshot.Users {
		for _, policyARN := range user.AttachedPolicies {
			for _, admin := range adminPolicies {
				if policyARN == admin {
					policyName := policyARN[strings.LastIndex(policyARN, "/")+1:]
					findings = append(findings, models.Finding{
						AccountID:   accountDBID,
						Type:        "OVERPERMISSIVE",
						Severity:    "CRITICAL",
						Title:       fmt.Sprintf("Admin policy directly attached to user: %s", user.UserName),
						Description: fmt.Sprintf("Policy %s is directly attached to IAM user — grants excessive privileges. Attach to a role instead.", policyName),
						Resource:    user.ARN,
						Status:      "open",
					})
					break
				}
			}
		}
	}

	for _, role := range snapshot.Roles {
		if isServiceLinkedRole(role.ARN) {
			continue
		}
		for _, policyARN := range role.AttachedPolicies {
			for _, admin := range adminPolicies {
				if policyARN == admin {
					policyName := policyARN[strings.LastIndex(policyARN, "/")+1:]
					findings = append(findings, models.Finding{
						AccountID:   accountDBID,
						Type:        "OVERPERMISSIVE",
						Severity:    "CRITICAL",
						Title:       fmt.Sprintf("Admin policy attached to role: %s", role.RoleName),
						Description: fmt.Sprintf("Role has %s attached — violates least privilege. Scope down permissions to only what is required.", policyName),
						Resource:    role.ARN,
						Status:      "open",
					})
					break
				}
			}
		}
	}

	return findings
}

func severityForAction(action string) string {
	if action == "*" || action == "iam:*" || action == "sts:*" {
		return "CRITICAL"
	}
	return "HIGH"
}
