-----
Product-name : Example Product
Company-name : Example Company
company-pkg-prefix : com.example
api-base-path : /api/v1
db-uri : mongodb://localhost:27017/example
allowed-cors-url : *
symbols-to-load : java
-----

announce "Generating SpringBoot Reactive Apis (monorepo) ..."

for module in @container.modules
set uses_reference = false
set uses_extended_reference = false
set uses_coded_value = false
for entity in module.entities-and-dtos
for property in entity.properties
set property_type = property | typename
if property_type == "Reference"
set uses_reference = true
end-if
if property_type == "ExtendedReference"
set uses_extended_reference = true
end-if
if property_type == "CodedValue"
set uses_coded_value = true
end-if
end-for
end-for
for embedded-type in module.embedded-types
for property in embedded-type.properties
set property_type = property | typename
if property_type == "Reference"
set uses_reference = true
end-if
if property_type == "ExtendedReference"
set uses_extended_reference = true
end-if
if property_type == "CodedValue"
set uses_coded_value = true
end-if
end-for
end-for
set module_needs_types = module.has-embedded-types
if uses_reference or uses_extended_reference or uses_coded_value
set module_needs_types = true
end-if

set working_dir = "/"

set module_folder_name = module.name| lowercase + kebabcase
set-str module_pkg_name
> {{company-pkg-prefix}}.{{module.name| package-case + lowercase}}
end-set
set module_folder_structure = module_pkg_name | replace(".", "/") //for creating java package structure

for entity in module.entities-and-dtos
set submodule_pkg_name = entity.name| package-case + lowercase
//set entity.folder_name = submodule_folder_name
set-str entity_pkg_name
> {{module_pkg_name}}.{{submodule_pkg_name}}
end-set

set apis = entity | apis

// check if only supported apis are passed

for api in apis

if api.is-create
    // supported
else-if api.is-update
    // supported
else-if api.is-delete
    // supported
else-if api.is-get-by-id
    // supported
else-if api.is-list
    // supported
else-if api.is-mutation-by-custom-logic or api.is-get-by-custom-logic
    // supported
else-if api.is-list-by-custom-logic
    // supported
else-if api.is-list-by-custom-props
    // supported
else
    fatal-error unknown api '{{api.name}}', with type '{{api.type}}'
end-if

end-for // apis for loop

set-str entity_dir
> /base-services/{{module_folder_name}}/src/{{module_folder_structure}}/{{submodule_pkg_name}}/
end-set

render-folder "entity-files" to entity_dir
//render-folder "entity-rest-api" to entity_dir
render-folder "entity-graphql-api" to entity_dir

end-for // entity for loop

----------- services (behavior-only classes, no persistence) -------------
for service in module.services
set-str service_pkg_name
> {{module_pkg_name}}
end-set

set-str service_dir
> /base-services/{{module_folder_name}}/src/{{module_folder_structure}}/
end-set

render-folder "service-files" to service_dir

end-for // service for loop

----------- embedded types -------------
for embedded-type in module.embedded-types
set-str embedded_type_pkg_name
> {{module_pkg_name}}.types
end-set

set-str embedded_type_dir
> /base-services/{{module_folder_name}}/src/{{module_folder_structure}}/types/
end-set

render-folder "embedded-type-files" to embedded_type_dir

end-for // embedded type for loop

set-str embedded_type_pkg_name
> {{module_pkg_name}}.types
end-set

set-str embedded_type_dir
> /base-services/{{module_folder_name}}/src/{{module_folder_structure}}/types/
end-set

render-folder "common-type-files" to embedded_type_dir

set-str  module_dir
> /base-services/{{module_folder_name}}/
end-set

render-folder "base-service-files" to module_dir

set-str module_src_dir
> /base-services/{{module_folder_name}}/src/{{module_folder_structure}}/
end-set

render-folder "base-service-files-src" to module_src_dir

call render-graphQl-schema()

// generate documentation
set working_dir = "/docs/class-diag"
set-str file_name
> {{module_folder_name}}.puml
end-set

render-file "plantuml.classes" as file_name

end-for // modules for loop

-------------- functions area -----------------------------------

func render-graphQl-schema()
    // generate graphQL schema
    set-str working_dir
    > /base-services/{{module_folder_name}}/resources/graphql
    end-set

    set-str file_name
    > {{module_folder_name}}.graphqls
    end-set

    render-file "graphql-schema-module" as file_name
end-func
