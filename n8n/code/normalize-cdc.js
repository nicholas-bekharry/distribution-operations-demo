// Code node: Run Once for All Items. Converts a CDC response into queue records.
const root=$input.first().json;
const responses=root.CDCResponse?.[0]?.QueryResponse || [];
const realmId=String(root.realm_id || 'SET_REALM_ID_IN_PREVIOUS_NODE');
const result=[];
for (const response of responses) for (const [entity,values] of Object.entries(response)) {
  if (!Array.isArray(values)) continue;
  for (const value of values) {
    const time=value.MetaData?.LastUpdatedTime || root.time || new Date().toISOString();
    result.push({json:{event_id:`cdc:${entity.toLowerCase()}:${value.Id}:${time}`,realm_id:realmId,
      entity_type:entity.toLowerCase(),quickbooks_id:String(value.Id),operation:value.status==='Deleted'?'deleted':'updated',
      event_time:time,status:'pending',payload:value}});
  }
}
return result;
