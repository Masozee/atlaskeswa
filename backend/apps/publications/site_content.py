"""
Editable public pages: `/v1/site-content/` and `/v1/site-content/<key>/`.

Like a survey template and its answers, each page carries the form that edits
it (`schema`) and the values (`content`). The dashboard renders the form from
the schema; public pages render the content.
"""

import json

from rest_framework import mixins, serializers, viewsets

from .models import SitePage
from .serializers import check_blocks, resolve_asset, unresolve_asset
from .views import IsAdminOrReadOnly

MAX_CONTENT_BYTES = 512 * 1024


def _is_asset_key(key):
    return key == 'src' or key.endswith('_src')


def map_assets(value, fn):
    """Apply `fn` to every asset string (`src` / `*_src` keys) inside `value`."""
    if isinstance(value, dict):
        return {
            key: fn(item) if _is_asset_key(key) and isinstance(item, str) else map_assets(item, fn)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [map_assets(item, fn) for item in value]
    return value


def _is_str_list(value):
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def check_field(field, value):
    """Raise ValidationError unless `value` fits the schema `field`."""
    label, kind = field['label'], field['type']
    if kind in ('text', 'textarea'):
        if not isinstance(value, str):
            raise serializers.ValidationError(f'{label}: harus berupa teks.')
    elif kind == 'paragraphs':
        if not _is_str_list(value):
            raise serializers.ValidationError(f'{label}: harus berupa daftar paragraf.')
    elif kind == 'image':
        if not (isinstance(value, dict) and isinstance(value.get('src'), str) and isinstance(value.get('alt'), str)):
            raise serializers.ValidationError(f'{label}: format gambar tidak valid.')
        if not field.get('optional') and not value['src'].strip():
            raise serializers.ValidationError(f'{label}: gambar wajib diisi.')
    elif kind == 'list':
        if not isinstance(value, list) or not all(isinstance(item, dict) for item in value):
            raise serializers.ValidationError(f'{label}: harus berupa daftar.')
        subfields = field.get('fields', [])
        for index, item in enumerate(value, start=1):
            for sub in subfields:
                sub_value = item.get(sub['key'], '')
                if not isinstance(sub_value, str):
                    raise serializers.ValidationError(f'{label} #{index}, {sub["label"]}: harus berupa teks.')
                if sub['type'] == 'image' and not sub_value.strip():
                    raise serializers.ValidationError(f'{label} #{index}: gambar wajib diisi.')
    elif kind == 'blocks':
        check_blocks(value, label)


def schema_fields(schema):
    return [field for section in schema for field in section.get('fields', [])]


class SitePageListSerializer(serializers.ModelSerializer):
    updated_by_name = serializers.SerializerMethodField()

    class Meta:
        model = SitePage
        fields = ['key', 'label', 'description', 'path', 'updated_by_name', 'updated_at']

    def get_updated_by_name(self, obj):
        user = obj.updated_by
        return (user.get_full_name() or user.email) if user else None


class SitePageSerializer(SitePageListSerializer):
    class Meta(SitePageListSerializer.Meta):
        fields = SitePageListSerializer.Meta.fields + ['schema', 'content']
        read_only_fields = ['key', 'label', 'description', 'path', 'schema', 'updated_at']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        request = self.context.get('request')
        data['content'] = map_assets(data['content'] or {}, lambda v: resolve_asset(request, v))
        return data

    def validate_content(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError('Konten harus berupa objek.')
        if len(json.dumps(value)) > MAX_CONTENT_BYTES:
            raise serializers.ValidationError('Konten terlalu besar.')
        fields = {field['key']: field for field in schema_fields(self.instance.schema)}
        unknown = sorted(set(value) - set(fields))
        if unknown:
            raise serializers.ValidationError(f'Kolom tidak dikenal: {", ".join(unknown)}.')
        for key, item in value.items():
            check_field(fields[key], item)
        return map_assets(value, unresolve_asset)

    def update(self, instance, validated_data):
        content = validated_data.get('content', {})
        # PUT and PATCH both send only the fields being changed; the rest stay.
        instance.content = {**instance.content, **content}
        instance.updated_by = self.context['request'].user
        instance.save()
        return instance


class SitePageViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """
    - GET list: the pages (no schema/content), for the dashboard.
    - GET <key>: schema and content. Public: the site renders from it.
    - PUT/PATCH <key>: admin edits content. Pages themselves are seeded,
      never created or deleted through the API.
    """

    permission_classes = [IsAdminOrReadOnly]
    lookup_field = 'key'
    lookup_value_regex = r'[-a-zA-Z0-9_]+'
    pagination_class = None
    queryset = SitePage.objects.select_related('updated_by')

    def get_serializer_class(self):
        return SitePageListSerializer if self.action == 'list' else SitePageSerializer
