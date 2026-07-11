from rest_framework import serializers

from contacts.models import Contact

from .models import Deal


class DealSerializer(serializers.ModelSerializer):
    contact_name = serializers.SerializerMethodField()
    contact_phone_number = serializers.SerializerMethodField()

    class Meta:
        model = Deal
        fields = [
            "id",
            "organization",
            "contact",
            "contact_name",
            "contact_phone_number",
            "title",
            "value",
            "stage",
            "status",
            "source",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "organization", "contact_name", "contact_phone_number", "created_at", "updated_at"]

    def get_contact_name(self, obj):
        if obj.contact_id is None:
            return ""
        return obj.contact.full_name or obj.contact.phone_number

    def get_contact_phone_number(self, obj):
        return obj.contact.phone_number if obj.contact_id else ""

    def validate_contact(self, value):
        organization = self.context["organization"]
        if value is not None and value.organization_id != organization.id:
            raise serializers.ValidationError("Contact must belong to the current organization.")
        return value

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Deal name is required.")
        return value

    def validate_value(self, value):
        if value < 0:
            raise serializers.ValidationError("Deal value cannot be negative.")
        return value

    def validate(self, attrs):
        organization = self.context["organization"]
        contact = attrs.get("contact", getattr(self.instance, "contact", None))
        status = attrs.get("status", getattr(self.instance, "status", Deal.STATUS_OPEN))

        if contact is not None and status == Deal.STATUS_OPEN:
            duplicate_deals = Deal.objects.filter(
                organization=organization,
                contact=contact,
                status=Deal.STATUS_OPEN,
            )
            if self.instance is not None:
                duplicate_deals = duplicate_deals.exclude(id=self.instance.id)
            if duplicate_deals.exists():
                raise serializers.ValidationError(
                    {"contact": "This contact already has an open deal."}
                )

        return attrs

    def create(self, validated_data):
        self.apply_stage_status_defaults(validated_data)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        self.apply_stage_status_defaults(validated_data)
        return super().update(instance, validated_data)

    def apply_stage_status_defaults(self, validated_data):
        if "stage" not in validated_data or "status" in validated_data:
            return
        if validated_data["stage"] == Deal.STAGE_WON:
            validated_data["status"] = Deal.STATUS_WON
        else:
            validated_data["status"] = Deal.STATUS_OPEN
