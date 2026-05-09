package analysis

import "strings"

func isServiceLinkedRole(arn string) bool {
	return strings.Contains(arn, ":role/aws-service-role/")
}
