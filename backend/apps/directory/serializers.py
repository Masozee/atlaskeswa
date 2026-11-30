from rest_framework import serializers
from .models import MainTypeOfCare, BasicStableInputsOfCare, TargetPopulation, ServiceType, Service, KategoriLayanan, KategoriFasilitas


LAYANAN_QUESTION_CODES = ('QL1', 'QL2')


def service_layanan(service):
    """The services a facility's surveys recorded, each with its own wording.

    Reads the QL1/QL2 choices across the facility's live surveys (a facility can
    be surveyed more than once) and pairs each with the facility-specific
    description stored on ``Service.layanan_descriptions``.
    """
    from apps.survey.models import QuestionChoice

    choices = (
        QuestionChoice.objects
        .filter(
            question__code__in=LAYANAN_QUESTION_CODES,
            selected_in_answers__response__service=service,
            selected_in_answers__response__deleted_at__isnull=True,
        )
        .select_related('question')
        .distinct()
        .order_by('question__code', 'order', 'id')
    )
    descriptions = service.layanan_descriptions or {}
    return [
        {
            'choice_id': choice.id,
            'question_code': choice.question.code,
            'label': choice.label,
            'description': (descriptions.get(str(choice.id)) or '').strip(),
        }
        for choice in choices
    ]


def clean_layanan_descriptions(value):
    """Validate the {choice_id: text} map, dropping empty entries."""
    if value in (None, ''):
        return {}
    if not isinstance(value, dict):
        raise serializers.ValidationError('Harus berupa objek {id_pilihan: deskripsi}.')
    cleaned = {}
    for key, text in value.items():
        if not str(key).isdigit():
            raise serializers.ValidationError(f'Kunci tidak valid: {key!r}.')
        if text is None:
            continue
        if not isinstance(text, str):
            raise serializers.ValidationError(f'Deskripsi untuk {key} harus teks.')
        text = text.strip()
        if len(text) > 2000:
            raise serializers.ValidationError(f'Deskripsi untuk {key} maksimal 2000 karakter.')
        if text:
            cleaned[str(key)] = text
    return cleaned


class MainTypeOfCareSerializer(serializers.ModelSerializer):
    """Serializer for MTC classification"""

    children_count = serializers.IntegerField(read_only=True)
    parent_code = serializers.CharField(source='parent.code', read_only=True, allow_null=True)

    class Meta:
        model = MainTypeOfCare
        fields = [
            'id', 'code', 'name', 'description', 'parent', 'parent_code',
            'is_healthcare', 'service_delivery_type', 'level',
            'is_active', 'children_count', 'created_at', 'updated_at'
        ]


class BasicStableInputsOfCareSerializer(serializers.ModelSerializer):
    """Serializer for BSIC classification"""

    kategori_layanan_name = serializers.CharField(source='kategori_layanan.name', read_only=True, allow_null=True)
    kategori_fasilitas_display = serializers.CharField(source='get_kategori_fasilitas_display', read_only=True)

    class Meta:
        model = BasicStableInputsOfCare
        fields = [
            'id', 'code', 'name', 'full_label',
            'kategori_layanan', 'kategori_layanan_name',
            'kategori_fasilitas', 'kategori_fasilitas_display',
            'description', 'is_active', 'created_at', 'updated_at',
        ]


class TargetPopulationSerializer(serializers.ModelSerializer):
    """Serializer for target population"""

    class Meta:
        model = TargetPopulation
        fields = ['id', 'name', 'description', 'is_active', 'created_at', 'updated_at']


class ServiceTypeSerializer(serializers.ModelSerializer):
    """Serializer for service type"""

    class Meta:
        model = ServiceType
        fields = ['id', 'name', 'description', 'is_active', 'created_at', 'updated_at']


class KategoriLayananSerializer(serializers.ModelSerializer):
    class Meta:
        model = KategoriLayanan
        fields = ['id', 'code', 'name', 'description', 'is_active', 'created_at', 'updated_at']


class KategoriFasilitasSerializer(serializers.ModelSerializer):
    facility_type_display = serializers.CharField(source='get_facility_type_display', read_only=True)

    class Meta:
        model = KategoriFasilitas
        fields = ['id', 'code', 'name', 'description', 'facility_type', 'facility_type_display', 'is_active', 'created_at', 'updated_at']


class ServiceListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for service listing"""

    mtc_code = serializers.CharField(source='mtc.code', read_only=True)
    mtc_name = serializers.CharField(source='mtc.name', read_only=True)
    bsic_code = serializers.CharField(source='bsic.code', read_only=True)
    bsic_name = serializers.CharField(source='bsic.name', read_only=True)
    kategori_fasilitas_display = serializers.CharField(source='bsic.get_kategori_fasilitas_display', read_only=True)
    service_type_name = serializers.CharField(source='service_type.name', read_only=True)
    total_professional_staff = serializers.ReadOnlyField()

    class Meta:
        model = Service
        fields = [
            'id', 'name', 'kecamatan', 'city', 'province', 'mtc_code', 'mtc_name',
            'bsic_code', 'bsic_name', 'kategori_fasilitas_display', 'service_type_name', 'bed_capacity',
            'total_professional_staff', 'is_verified', 'is_active', 'created_at'
        ]


class ServiceDetailSerializer(serializers.ModelSerializer):
    """Detailed serializer for service"""

    mtc = MainTypeOfCareSerializer(read_only=True)
    bsic = BasicStableInputsOfCareSerializer(read_only=True)
    service_type = ServiceTypeSerializer(read_only=True)
    target_populations = TargetPopulationSerializer(many=True, read_only=True)
    total_professional_staff = serializers.ReadOnlyField()
    created_by_email = serializers.EmailField(source='created_by.email', read_only=True)
    verified_by_email = serializers.EmailField(source='verified_by.email', read_only=True)
    layanan = serializers.SerializerMethodField()

    # Write-only fields for creation/update
    mtc_id = serializers.PrimaryKeyRelatedField(
        queryset=MainTypeOfCare.objects.all(),
        source='mtc',
        write_only=True,
        required=False,
        allow_null=True
    )
    bsic_id = serializers.PrimaryKeyRelatedField(
        queryset=BasicStableInputsOfCare.objects.all(),
        source='bsic',
        write_only=True,
        required=False,
        allow_null=True
    )
    service_type_id = serializers.PrimaryKeyRelatedField(
        queryset=ServiceType.objects.all(),
        source='service_type',
        write_only=True,
        required=False,
        allow_null=True
    )
    target_population_ids = serializers.PrimaryKeyRelatedField(
        queryset=TargetPopulation.objects.all(),
        source='target_populations',
        many=True,
        write_only=True,
        required=False
    )

    class Meta:
        model = Service
        fields = [
            'id', 'name', 'description', 'mtc', 'mtc_id', 'bsic', 'bsic_id',
            'service_type', 'service_type_id', 'target_populations', 'target_population_ids',
            'phone_number', 'email', 'website', 'address', 'kecamatan', 'city', 'province',
            'postal_code', 'latitude', 'longitude', 'bed_capacity', 'staff_count',
            'psychiatrist_count', 'psychologist_count', 'nurse_count', 'social_worker_count',
            'total_professional_staff', 'operating_hours', 'is_24_7', 'accepts_emergency',
            'accepts_bpjs', 'accepts_private_insurance', 'funding_sources',
            'is_verified', 'is_active', 'created_by', 'created_by_email',
            'verified_by', 'verified_by_email', 'verified_at', 'created_at', 'updated_at',
            'layanan_descriptions', 'layanan',
        ]
        read_only_fields = ['id', 'created_by', 'verified_by', 'verified_at', 'created_at', 'updated_at']

    def get_layanan(self, obj):
        return service_layanan(obj)

    def validate_layanan_descriptions(self, value):
        return clean_layanan_descriptions(value)


class ServiceCreateUpdateSerializer(serializers.ModelSerializer):
    """Serializer for creating/updating services"""

    target_population_ids = serializers.PrimaryKeyRelatedField(
        queryset=TargetPopulation.objects.all(),
        source='target_populations',
        many=True,
        required=False
    )

    class Meta:
        model = Service
        fields = [
            'name', 'description', 'mtc', 'bsic', 'service_type',
            'target_population_ids', 'phone_number', 'email', 'website',
            'address', 'kecamatan', 'city', 'province', 'postal_code', 'latitude', 'longitude',
            'bed_capacity', 'staff_count', 'psychiatrist_count', 'psychologist_count',
            'nurse_count', 'social_worker_count', 'operating_hours', 'is_24_7',
            'accepts_emergency', 'accepts_bpjs', 'accepts_private_insurance',
            'funding_sources', 'is_active', 'layanan_descriptions'
        ]

    def validate_layanan_descriptions(self, value):
        return clean_layanan_descriptions(value)


class ServiceQuickCreateSerializer(serializers.ModelSerializer):
    """Minimal serializer for quick service creation from mobile app"""

    class Meta:
        model = Service
        fields = [
            'name', 'kecamatan', 'city',
        ]
