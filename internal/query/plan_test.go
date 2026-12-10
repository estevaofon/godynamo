package query

import (
	"testing"

	"github.com/godynamo/internal/dynamo"
)

func planFor(t *testing.T, info *dynamo.TableInfo, conds []Condition) Plan {
	t.Helper()
	expr, names, values := BuildExpression(conds)
	return BuildPlan(info, expr, names, values)
}

func TestPlanPartitionKeyEqualsUsesQuery(t *testing.T) {
	p := planFor(t, &dynamo.TableInfo{PartitionKey: "id"},
		[]Condition{{Name: "id", Operator: OpEquals, Value: "1"}})
	if p.Mode != ModeQuery {
		t.Fatalf("want ModeQuery, got %v", p.Mode)
	}
	if p.IndexName != "" {
		t.Fatalf("want table query (no index), got %q", p.IndexName)
	}
	if p.KeyConditionExpression != "#pk = :val0" {
		t.Fatalf("keyCond=%q", p.KeyConditionExpression)
	}
	if p.Names["#pk"] != "id" {
		t.Fatalf("names=%v", p.Names)
	}
	if p.Values[":val0"] != float64(1) {
		t.Fatalf("values=%v", p.Values)
	}
	if p.FilterExpression != "" {
		t.Fatalf("filter=%q", p.FilterExpression)
	}
}

func TestPlanGSIPartitionKeyEqualsUsesIndexQuery(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey: "id",
		GSIs:         []dynamo.IndexInfo{{Name: "by-email", PartitionKey: "email"}},
	}
	p := planFor(t, info, []Condition{{Name: "email", Operator: OpEquals, Value: "a@b.com"}})
	if p.Mode != ModeQuery {
		t.Fatalf("want ModeQuery, got %v", p.Mode)
	}
	if p.IndexName != "by-email" {
		t.Fatalf("index=%q", p.IndexName)
	}
	if p.Names["#pk"] != "email" {
		t.Fatalf("names=%v", p.Names)
	}
}

func TestPlanQueryWithAdditionalFilter(t *testing.T) {
	p := planFor(t, &dynamo.TableInfo{PartitionKey: "id"}, []Condition{
		{Name: "id", Operator: OpEquals, Value: "1"},
		{Name: "status", Operator: OpEquals, Value: "active"},
	})
	if p.Mode != ModeQuery {
		t.Fatalf("want ModeQuery, got %v", p.Mode)
	}
	if p.KeyConditionExpression != "#pk = :val0" {
		t.Fatalf("keyCond=%q", p.KeyConditionExpression)
	}
	if p.FilterExpression != "#attr1 = :val1" {
		t.Fatalf("filter=%q", p.FilterExpression)
	}
	if p.Names["#pk"] != "id" || p.Names["#attr1"] != "status" {
		t.Fatalf("names=%v", p.Names)
	}
	if p.Values[":val0"] != float64(1) || p.Values[":val1"] != "active" {
		t.Fatalf("values=%v", p.Values)
	}
}

func TestPlanNonKeyAttributeUsesScan(t *testing.T) {
	p := planFor(t, &dynamo.TableInfo{PartitionKey: "id"},
		[]Condition{{Name: "status", Operator: OpEquals, Value: "active"}})
	if p.Mode != ModeScan {
		t.Fatalf("want ModeScan, got %v", p.Mode)
	}
	if p.FilterExpression != "#attr0 = :val0" {
		t.Fatalf("filter=%q", p.FilterExpression)
	}
	if p.Names["#attr0"] != "status" {
		t.Fatalf("names=%v", p.Names)
	}
}

func TestPlanNonEqualsFirstUsesScan(t *testing.T) {
	p := planFor(t, &dynamo.TableInfo{PartitionKey: "id"},
		[]Condition{{Name: "id", Operator: OpGreaterThan, Value: "1"}})
	if p.Mode != ModeScan {
		t.Fatalf("want ModeScan, got %v", p.Mode)
	}
}

func TestPlanNoFilterIsScan(t *testing.T) {
	p := BuildPlan(&dynamo.TableInfo{PartitionKey: "id"}, "", nil, nil)
	if p.Mode != ModeScan {
		t.Fatalf("want ModeScan, got %v", p.Mode)
	}
	if p.FilterExpression != "" {
		t.Fatalf("filter=%q", p.FilterExpression)
	}
}

func TestPlanNilInfoIsScan(t *testing.T) {
	expr, names, values := BuildExpression([]Condition{{Name: "id", Operator: OpEquals, Value: "1"}})
	p := BuildPlan(nil, expr, names, values)
	if p.Mode != ModeScan {
		t.Fatalf("want ModeScan, got %v", p.Mode)
	}
}

func TestPlanExistsFirstIsScan(t *testing.T) {
	p := planFor(t, &dynamo.TableInfo{PartitionKey: "id"},
		[]Condition{{Name: "id", Operator: OpExists, Value: ""}})
	if p.Mode != ModeScan {
		t.Fatalf("want ModeScan, got %v", p.Mode)
	}
}

func TestPlanForIndexForcesGSI(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey: "id",
		GSIs:         []dynamo.IndexInfo{{Name: "by-user", PartitionKey: "user_id"}},
	}
	conds := []Condition{
		{Name: "status", Operator: OpEquals, Value: "active"},
		{Name: "user_id", Operator: OpEquals, Value: "u1"},
	}
	p, err := PlanForIndex(info, conds, "by-user")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if p.Mode != ModeQuery {
		t.Fatalf("want ModeQuery, got %v", p.Mode)
	}
	if p.IndexName != "by-user" {
		t.Fatalf("index=%q", p.IndexName)
	}
	if p.KeyConditionExpression != "#pk = :pkval" {
		t.Fatalf("keyCond=%q", p.KeyConditionExpression)
	}
	if p.Names["#pk"] != "user_id" {
		t.Fatalf("names=%v", p.Names)
	}
	if p.Values[":pkval"] != "u1" {
		t.Fatalf("values=%v", p.Values)
	}
	// BuildExpression numbers placeholders from #attr0/:val0 for the conds it
	// receives, so the lone remaining "status" condition is #attr0 here.
	if p.FilterExpression != "#attr0 = :val0" {
		t.Fatalf("filter=%q", p.FilterExpression)
	}
	if p.Names["#attr0"] != "status" || p.Values[":val0"] != "active" {
		t.Fatalf("filter names/values=%v %v", p.Names, p.Values)
	}
}

func TestPlanForIndexForcesBaseTable(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey: "id",
		GSIs:         []dynamo.IndexInfo{{Name: "by-user", PartitionKey: "user_id"}},
	}
	// user_id matches the GSI, but forcing "" must use the table PK "id".
	conds := []Condition{
		{Name: "user_id", Operator: OpEquals, Value: "u1"},
		{Name: "id", Operator: OpEquals, Value: "42"},
	}
	p, err := PlanForIndex(info, conds, "")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if p.IndexName != "" {
		t.Fatalf("want base table, got index %q", p.IndexName)
	}
	if p.Names["#pk"] != "id" {
		t.Fatalf("names=%v", p.Names)
	}
	if p.Values[":pkval"] != float64(42) {
		t.Fatalf("pkval=%v (%T)", p.Values[":pkval"], p.Values[":pkval"])
	}
}

func TestPlanForIndexErrorsWithoutEqualityOnPK(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey: "id",
		GSIs:         []dynamo.IndexInfo{{Name: "by-user", PartitionKey: "user_id"}},
	}
	conds := []Condition{{Name: "user_id", Operator: OpBeginsWith, Value: "u"}}
	if _, err := PlanForIndex(info, conds, "by-user"); err == nil {
		t.Fatal("want error when no equality on the index PK")
	}
}

func TestPlanForIndexErrorsOnUnknownIndex(t *testing.T) {
	info := &dynamo.TableInfo{PartitionKey: "id"}
	conds := []Condition{{Name: "id", Operator: OpEquals, Value: "1"}}
	if _, err := PlanForIndex(info, conds, "nope"); err == nil {
		t.Fatal("want error on unknown index")
	}
}

func TestPlanForIndexNilInfo(t *testing.T) {
	conds := []Condition{{Name: "id", Operator: OpEquals, Value: "1"}}
	if _, err := PlanForIndex(nil, conds, ""); err == nil {
		t.Fatal("want error when table schema is nil")
	}
}

// Regression for the "Condition parameter type does not match schema type"
// ValidationException: the key condition value must follow the schema type.
func TestPlanStringPartitionKeyWithNumericValueQueriesAsString(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey:   "pk",
		PartitionType:  "S",
		AttributeTypes: map[string]string{"pk": "S"},
	}
	expr, names, values := BuildTypedExpression(
		[]Condition{{Name: "pk", Operator: OpEquals, Value: "227059"}}, info.AttributeTypes)
	p := BuildPlan(info, expr, names, values)
	if p.Mode != ModeQuery {
		t.Fatalf("want ModeQuery, got %v", p.Mode)
	}
	if got, ok := p.Values[":val0"].(string); !ok || got != "227059" {
		t.Fatalf(":val0=%#v (%T), want string \"227059\"", p.Values[":val0"], p.Values[":val0"])
	}
}

func TestPlanForIndexStringKeyWithNumericValueQueriesAsString(t *testing.T) {
	info := &dynamo.TableInfo{
		PartitionKey:   "pk",
		GSIs:           []dynamo.IndexInfo{{Name: "by-tenant", PartitionKey: "tenant"}},
		AttributeTypes: map[string]string{"pk": "S", "tenant": "S", "version": "N"},
	}
	// Forced base table.
	p, err := PlanForIndex(info, []Condition{{Name: "pk", Operator: OpEquals, Value: "227059"}}, "")
	if err != nil {
		t.Fatal(err)
	}
	if got, ok := p.Values[":pkval"].(string); !ok || got != "227059" {
		t.Fatalf("table :pkval=%#v (%T), want string", p.Values[":pkval"], p.Values[":pkval"])
	}
	// Forced GSI, plus a typed remaining filter condition.
	p, err = PlanForIndex(info, []Condition{
		{Name: "tenant", Operator: OpEquals, Value: "42"},
		{Name: "pk", Operator: OpEquals, Value: "7"},
		{Name: "version", Operator: OpEquals, Value: "3"},
	}, "by-tenant")
	if err != nil {
		t.Fatal(err)
	}
	if p.Values[":pkval"] != "42" {
		t.Fatalf("gsi :pkval=%#v, want string \"42\"", p.Values[":pkval"])
	}
	if p.Values[":val0"] != "7" {
		t.Fatalf("filter on S attribute=%#v, want string \"7\"", p.Values[":val0"])
	}
	if p.Values[":val1"] != float64(3) {
		t.Fatalf("filter on N attribute=%#v, want float64 3", p.Values[":val1"])
	}
}
