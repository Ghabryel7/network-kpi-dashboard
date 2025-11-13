// backend/services/athenaService.js
const {
    AthenaClient,
    StartQueryExecutionCommand,
    GetQueryExecutionCommand,
    GetQueryResultsCommand
} = require("@aws-sdk/client-athena");

const ATHENA_DB = 'desempenho_db';
const S3_OUTPUT_LOCATION = 's3://bucket-surf-desempenho/athena-results/'; // Verifique se o nome do bucket está correto
const ATHENA_REGION = 'sa-east-1'; // Sua região

const athenaClient = new AthenaClient({ region: ATHENA_REGION });

/**
 * Executa uma consulta SQL no Athena e aguarda sua conclusão.
 * @param {string} sqlQuery A consulta SQL a ser executada.
 * @returns {Promise<Array<Object>>} Uma promessa que resolve para os resultados da consulta.
 */
async function query(sqlQuery) {
    console.log(`[AthenaService] Executando query: ${sqlQuery}`);

    const startQueryCmd = new StartQueryExecutionCommand({
        QueryString: sqlQuery,
        QueryExecutionContext: { Database: ATHENA_DB },
        ResultConfiguration: { OutputLocation: S3_OUTPUT_LOCATION },
    });

    try {
        const { QueryExecutionId } = await athenaClient.send(startQueryCmd);
        console.log(`[AthenaService] Query iniciada com ID: ${QueryExecutionId}`);

        // Espera a query finalizar
        await waitForQueryCompletion(QueryExecutionId);

        // Busca os resultados
        const results = await getQueryResults(QueryExecutionId);
        return results;

    } catch (error) {
        console.error('[AthenaService] Erro ao executar a query no Athena:', error);
        throw error; // Propaga o erro para o chamador
    }
}

/**
 * Verifica o status de uma execução de query em intervalos regulares.
 * @param {string} queryExecutionId O ID da execução da query.
 */
async function waitForQueryCompletion(queryExecutionId) {
    const getQueryExecutionCmd = new GetQueryExecutionCommand({ QueryExecutionId: queryExecutionId });

    while (true) {
        const result = await athenaClient.send(getQueryExecutionCmd);
        const status = result.QueryExecution.Status.State;

        if (status === 'SUCCEEDED') {
            console.log(`[AthenaService] Query ${queryExecutionId} concluída com sucesso.`);
            return;
        }

        if (status === 'FAILED' || status === 'CANCELLED') {
            const reason = result.QueryExecution.Status.StateChangeReason;
            console.error(`[AthenaService] Query ${queryExecutionId} falhou. Motivo: ${reason}`);
            throw new Error(`Query no Athena falhou: ${reason}`);
        }

        // Espera 500ms antes de verificar novamente
        await new Promise(resolve => setTimeout(resolve, 500));
    }
}

/**
 * Busca e formata os resultados de uma query concluída.
 * @param {string} queryExecutionId O ID da execução da query.
 * @returns {Promise<Array<Object>>} Os resultados formatados.
 */
async function getQueryResults(queryExecutionId) {
    const getQueryResultsCmd = new GetQueryResultsCommand({ QueryExecutionId: queryExecutionId });
    const data = await athenaClient.send(getQueryResultsCmd);

    // A primeira linha (Header) contém os nomes das colunas
    const header = data.ResultSet.Rows[0].Data.map(col => col.VarCharValue);
    const rows = data.ResultSet.Rows.slice(1);

    const formattedResults = rows.map(row => {
        const rowData = {};
        row.Data.forEach((col, index) => {
            rowData[header[index]] = col.VarCharValue;
        });
        return rowData;
    });

    console.log(`[AthenaService] ${formattedResults.length} resultados obtidos.`);
    return formattedResults;
}

module.exports = { query };