// Package query provides UI-agnostic DynamoDB filter-expression building and
// Query-vs-Scan planning, shared by the terminal TUI and the GUI bridge.
package query

import (
	"fmt"
	"strconv"
	"strings"
)

// Operator is a filter comparison operator. The order matches the TUI's
// ui.FilterOperator exactly, so an int conversion between the two is valid.
type Operator int

const (
	OpEquals Operator = iota
	OpNotEquals
	OpGreaterThan
	OpLessThan
	OpGreaterOrEqual
	OpLessOrEqual
	OpContains
	OpNotContains
	OpBeginsWith
	OpExists
	OpNotExists
)

// Condition is one filter row: an attribute name, an operator, and a raw value.
type Condition struct {
	Name     string
	Operator Operator
	Value    string
}

// ParseValue coerces a raw string to number, bool, null, or string by guessing
// from its text. It is only a fallback for attributes whose type the table
// schema does not declare; see typedValue. Verbatim port of the TUI's parseValue.
func ParseValue(value string) interface{} {
	if f, err := strconv.ParseFloat(value, 64); err == nil {
		return f
	}
	if strings.ToLower(value) == "true" {
		return true
	}
	if strings.ToLower(value) == "false" {
		return false
	}
	if strings.ToLower(value) == "null" {
		return nil
	}
	return value
}

// typedValue picks the DynamoDB type for a comparison value. When the table
// schema declares the attribute as a String (attrTypes[name] == "S") the raw
// text is sent as-is: a String key holding digits ("227059") must not be
// guessed as a Number, or DynamoDB rejects the Query with "Condition parameter
// type does not match schema type" (and a Scan silently matches nothing).
// Attributes the schema does not declare keep the ParseValue inference.
func typedValue(name, value string, attrTypes map[string]string) interface{} {
	if attrTypes[name] == "S" {
		return value
	}
	return ParseValue(value)
}

// BuildExpression builds a DynamoDB filter expression from conditions, inferring
// every value's type from its text. Prefer BuildTypedExpression when the table
// schema is known.
func BuildExpression(conds []Condition) (string, map[string]string, map[string]interface{}) {
	return BuildTypedExpression(conds, nil)
}

// BuildTypedExpression builds a DynamoDB filter expression from conditions.
// attrTypes maps attribute names to their schema-declared scalar type ("S",
// "N", "B") — dynamo.TableInfo.AttributeTypes — and may be nil; see typedValue.
// Port of the TUI's FilterBuilder.BuildExpression, operating on []Condition
// instead of textinput widgets (same placeholders, same skips).
func BuildTypedExpression(conds []Condition, attrTypes map[string]string) (string, map[string]string, map[string]interface{}) {
	var expressions []string
	attrNames := make(map[string]string)
	attrValues := make(map[string]interface{})
	valueCounter := 0

	for _, cond := range conds {
		name := strings.TrimSpace(cond.Name)
		value := strings.TrimSpace(cond.Value)

		if name == "" {
			continue
		}

		namePlaceholder := fmt.Sprintf("#attr%d", len(attrNames))

		var expr string

		switch cond.Operator {
		case OpEquals:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s = %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpNotEquals:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s <> %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpGreaterThan:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s > %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpLessThan:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s < %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpGreaterOrEqual:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s >= %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpLessOrEqual:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = typedValue(name, value, attrTypes)
			expr = fmt.Sprintf("%s <= %s", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpContains:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = value
			expr = fmt.Sprintf("contains(%s, %s)", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpNotContains:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = value
			expr = fmt.Sprintf("NOT contains(%s, %s)", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpBeginsWith:
			if value == "" {
				continue
			}
			valuePlaceholder := fmt.Sprintf(":val%d", valueCounter)
			attrValues[valuePlaceholder] = value
			expr = fmt.Sprintf("begins_with(%s, %s)", namePlaceholder, valuePlaceholder)
			valueCounter++
		case OpExists:
			expr = fmt.Sprintf("attribute_exists(%s)", namePlaceholder)
		case OpNotExists:
			expr = fmt.Sprintf("attribute_not_exists(%s)", namePlaceholder)
		}

		if expr != "" {
			attrNames[namePlaceholder] = name
			expressions = append(expressions, expr)
		}
	}

	if len(expressions) == 0 {
		return "", nil, nil
	}

	return strings.Join(expressions, " AND "), attrNames, attrValues
}
