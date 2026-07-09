from rest_framework import serializers

from conversations.models import Conversation

from .models import AutomationLog, AutomationRule


SUPPORTED_ACTION_TYPES = {
    "add_tag",
    "assign_agent",
    "update_conversation_status",
    "send_message",
    "send_template",
    "add_conversation_note",
    "add_contact_note",
}

SUPPORTED_CONDITION_FIELDS = {
    "contact_source",
    "message_text_contains",
    "conversation_status",
    "contact_has_tag",
}

SUPPORTED_CONDITION_OPERATORS = {"equals", "contains", "icontains"}


class AutomationRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = AutomationRule
        fields = [
            "id",
            "organization",
            "name",
            "description",
            "trigger_type",
            "conditions_json",
            "actions_json",
            "is_active",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "organization", "created_by", "created_at", "updated_at"]

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Automation name is required.")
        return value.strip()

    def validate_conditions_json(self, value):
        if value in [None, ""]:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Conditions must be a JSON array.")
        for index, condition in enumerate(value, start=1):
            if not isinstance(condition, dict):
                raise serializers.ValidationError(f"Condition {index} must be an object.")
            field = condition.get("field")
            if field not in SUPPORTED_CONDITION_FIELDS:
                raise serializers.ValidationError(f"Condition {index} has unsupported field: {field}.")
            operator = condition.get("operator", "equals")
            if operator not in SUPPORTED_CONDITION_OPERATORS:
                raise serializers.ValidationError(f"Condition {index} has unsupported operator: {operator}.")
            if "value" not in condition or str(condition.get("value", "")).strip() == "":
                raise serializers.ValidationError(f"Condition {index} requires value.")
        return value

    def validate_actions_json(self, value):
        if value in [None, ""]:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Actions must be a JSON array.")
        allowed_statuses = [choice[0] for choice in Conversation.STATUS_CHOICES]
        for index, action in enumerate(value, start=1):
            if not isinstance(action, dict):
                raise serializers.ValidationError(f"Action {index} must be an object.")
            action_type = action.get("type")
            if action_type not in SUPPORTED_ACTION_TYPES:
                raise serializers.ValidationError(f"Action {index} has unsupported type: {action_type}.")
            if action_type == "add_tag" and not str(action.get("tag_name", "")).strip():
                raise serializers.ValidationError(f"Action {index} add_tag requires tag_name.")
            if action_type == "assign_agent" and not (
                action.get("agent_id") or action.get("user_id") or str(action.get("agent_email", "")).strip()
            ):
                raise serializers.ValidationError(
                    f"Action {index} assign_agent requires agent_id, user_id, or agent_email."
                )
            if action_type == "update_conversation_status" and action.get("status") not in allowed_statuses:
                raise serializers.ValidationError(
                    f"Action {index} update_conversation_status requires a valid status."
                )
            if action_type == "send_message" and not str(action.get("text", "")).strip():
                raise serializers.ValidationError(f"Action {index} send_message requires text.")
            if action_type == "send_template":
                has_template_id = bool(action.get("template_id"))
                has_template_name = bool(str(action.get("template_name", "")).strip())
                has_language = bool(str(action.get("language", "")).strip())
                if not has_template_id and not (has_template_name and has_language):
                    raise serializers.ValidationError(
                        f"Action {index} send_template requires template_id or template_name and language."
                    )
                parameters = action.get("parameters", [])
                if parameters and not isinstance(parameters, list):
                    raise serializers.ValidationError(f"Action {index} send_template parameters must be a JSON array.")
            if action_type in {"add_conversation_note", "add_contact_note"} and not str(action.get("note", "")).strip():
                raise serializers.ValidationError(f"Action {index} {action_type} requires note.")
        return value


class AutomationLogSerializer(serializers.ModelSerializer):
    rule_name = serializers.CharField(source="rule.name", read_only=True)

    class Meta:
        model = AutomationLog
        fields = [
            "id",
            "organization",
            "rule",
            "rule_name",
            "trigger_type",
            "status",
            "message",
            "context_json",
            "created_at",
        ]
        read_only_fields = fields
